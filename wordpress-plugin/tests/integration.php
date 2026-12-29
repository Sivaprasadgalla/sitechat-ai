<?php
/**
 * Integration tests. Run on a throwaway site with the plugin active:
 *   wp eval-file wordpress-plugin/tests/integration.php
 * They create and delete their own posts and restore the settings afterwards. No AI calls are made.
 */

use SiteChat\ACF;
use SiteChat\Chat;
use SiteChat\DB;
use SiteChat\Indexer;
use SiteChat\Reader;
use SiteChat\Search;
use SiteChat\Settings;
use SiteChat\Widget;
use SiteChat\Woo;

$failed = 0;
$passed = 0;
$check  = function ( $name, $ok, $got = null ) use ( &$failed, &$passed ) {
	if ( $ok ) {
		++$passed;
		return;
	}
	++$failed;
	echo "FAIL $name\n     got: " . wp_json_encode( $got, JSON_UNESCAPED_UNICODE ) . "\n";
};
$before = get_option( Settings::OPTION );
$made   = array();
$make   = function ( $args ) use ( &$made ) {
	$id     = wp_insert_post( array_merge( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Zebrafish test' ), $args ) );
	$made[] = $id;
	return $id;
};
$rows   = function ( $id ) {
	global $wpdb;
	return $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . DB::table( 'sections' ) . ' WHERE post_id = %d ORDER BY id', $id ) ); // phpcs:ignore
};
update_option( Settings::OPTION, array_merge( Settings::all(), array( 'enabled' => true, 'license_key' => 'sc_testtesttesttesttesttest', 'platform_url' => 'https://platform.test', 'store_chats' => true, 'visitor_limit' => 200, 'visitor_daily' => 2000, 'site_daily' => 100000, 'post_types' => array( 'page', 'post', 'product' ) ) ) );

/* Splitting */
$parts = Reader::split( '<p>Intro text</p><script>bad()</script><nav>Menu</nav><h2 id="a">First &amp; best</h2><ul><li>One</li><li>Two</li></ul><table><tr><td>Mon</td><td>9–5</td></tr></table><h3>हिंदी</h3><p>नमस्ते</p>' );
$check( 'splits at headings', 3 === count( $parts ) && 'First & best' === $parts[1]['heading'] && 'a' === $parts[1]['anchor'], $parts );
$check( 'keeps lists and tables', false !== strpos( $parts[1]['content'], '- One' ) && false !== strpos( $parts[1]['content'], 'Mon | 9–5' ), $parts[1] );
$check( 'drops scripts and menus', false === strpos( wp_json_encode( $parts ), 'bad' ) && false === strpos( wp_json_encode( $parts ), 'Menu' ), $parts );
$check( 'keeps Hindi', 'नमस्ते' === $parts[2]['content'], $parts[2] );
$long = Reader::chunks( str_repeat( 'यह एक वाक्य है। ', 400 ) );
$check( 'cuts long text safely', count( $long ) > 3 && max( array_map( 'mb_strlen', $long ) ) <= Reader::MAX_CHARS && mb_check_encoding( implode( '', $long ), 'UTF-8' ), count( $long ) );

/* Indexing and visibility */
$id = $make( array( 'post_content' => '<p>The zebrafish tank opens at noon.</p>' ) );
Indexer::index( $id );
$first = $rows( $id );
$check( 'indexes a public page', 1 === count( $first ), $first );
Indexer::index( $id );
$check( 'skips unchanged pages', $first[0]->id === $rows( $id )[0]->id );
wp_update_post( array( 'ID' => $id, 'post_content' => '<p>The zebrafish tank opens at dusk.</p>' ) );
Indexer::process( 1000 );
$check( 'picks up edits', false !== strpos( $rows( $id )[0]->content, 'dusk' ), $rows( $id ) );
$check( 'finds it by word', in_array( (string) $id, wp_list_pluck( Search::find( array( 'zebrafish' ) ), 'post_id' ), true ) );
$phrase = $make( array( 'post_title' => 'Teal Porcelain Goblet', 'post_content' => 'Holds water.' ) );
Indexer::index( $phrase );
$check( 'finds a phrase with a word in between', in_array( (string) $phrase, wp_list_pluck( Search::find( array( 'teal goblet' ) ), 'post_id' ), true ) );
$check( 'ignores parts of words', ! Search::find( array( 'brafish' ) ) );
$check( "never answers from the visitor's words alone", ! Search::find( array( 'xylophone' ), 'zebrafish xylophone' ) );
$tank = array();
for ( $i = 0; $i < 9; $i++ ) {
	$tank[] = $make( array( 'post_title' => "Narwhal tank $i", 'post_content' => 'narwhal narwhal narwhal' ) );
	Indexer::index( end( $tank ) );
}
$ferry = $make( array( 'post_title' => 'Travel', 'post_content' => 'The ferry leaves from Quixport.' ) );
Indexer::index( $ferry );
$found = wp_list_pluck( Search::find( array( 'narwhal' ), 'narwhal trips from quixport' ), 'post_id' );
$check( 'adds the second topic of a question', in_array( (string) $ferry, $found, true ) && count( $found ) <= Search::LIMIT + 3, $found );
$found = wp_list_pluck( Search::find( array( 'narwhal' ), '', array( $tank[8] ) ), 'post_id' );
$check( 'searches only the given posts', array( (string) $tank[8] ) === $found, $found );
$check( 'treats wildcards as text', ! Search::find( array( '%', '_' ) ), Search::find( array( '%', '_' ) ) );
$check( 'is safe with quotes', array() === Search::find( array( "x' OR 1=1 --" ) ) );
wp_update_post( array( 'ID' => $id, 'post_status' => 'draft' ) );
$check( 'removes drafts at once', ! $rows( $id ) );
foreach ( array( 'private' => array( 'post_status' => 'private' ), 'password' => array( 'post_password' => 'x' ), 'scheduled' => array( 'post_status' => 'future', 'post_date' => gmdate( 'Y-m-d H:i:s', time() + 99999 ) ) ) as $name => $args ) {
	$hidden = $make( array_merge( array( 'post_content' => 'zebrafish secret' ), $args ) );
	Indexer::index( $hidden );
	$check( "never indexes $name pages", ! $rows( $hidden ) );
}
$out = $make( array( 'post_content' => 'zebrafish kept out' ) );
update_post_meta( $out, '_sitechat_exclude', 1 );
Indexer::index( $out );
$check( 'respects "keep out of the chat"', ! $rows( $out ) );
$stale = $make( array( 'post_content' => '<p>quokka hours</p>' ) );
Indexer::index( $stale );
global $wpdb;
$wpdb->update( $wpdb->posts, array( 'post_status' => 'private' ), array( 'ID' => $stale ) ); // Bypasses the save hooks on purpose.
clean_post_cache( $stale );
$check( 'checks visibility again when answering', $rows( $stale ) && ! Search::find( array( 'quokka' ) ) );
if ( class_exists( '\Elementor\Plugin' ) ) {
	$el = $make( array( 'post_content' => 'stored text' ) );
	foreach ( array( '_elementor_edit_mode' => 'builder', '_elementor_version' => '3.0.0', '_elementor_template_type' => 'wp-page' ) as $key => $value ) {
		update_post_meta( $el, $key, $value );
	}
	update_post_meta( $el, '_elementor_data', wp_slash( wp_json_encode( array( array( 'id' => 'a1b2c3d', 'elType' => 'container', 'settings' => array(), 'elements' => array( array( 'id' => 'b1b2c3d', 'elType' => 'widget', 'widgetType' => 'text-editor', 'settings' => array( 'editor' => '<p>Axolotl feeding</p>' ), 'elements' => array() ) ) ) ) ) ) );
	Indexer::index( $el );
	$check( 'reads Elementor pages', $rows( $el ) && false !== strpos( $rows( $el )[0]->content, 'Axolotl' ), $rows( $el ) );
}

/* ACF formatting, with the raw values ACF stores. Covers ACF PRO types without needing PRO. */
$f   = function ( $name, $type, $more = array() ) {
	return array_merge( array( 'key' => "field_$name", 'name' => $name, 'label' => ucfirst( $name ), 'type' => $type ), $more );
};
$sub = array( $f( 'day', 'text' ), $f( 'hours', 'text' ), $f( 'pin', 'password' ), $f( 'mail', 'email' ) );
$check( 'ACF number', 'Beds: 0' === ACF::format( $f( 'beds', 'number' ), '0' ), ACF::format( $f( 'beds', 'number' ), '0' ) );
$check( 'ACF date', 'When: 15 January 2027' === ACF::format( $f( 'when', 'date_picker' ), '20270115' ) );
$check( 'ACF choice label', 'Kind: Full' === ACF::format( $f( 'kind', 'select', array( 'choices' => array( 'f' => 'Full' ) ) ), 'f' ) );
$repeater = ACF::format( $f( 'times', 'repeater', array( 'sub_fields' => $sub ) ), array( array( 'field_day' => 'Mon', 'field_hours' => '9-5', 'field_pin' => '1234', 'field_mail' => 'a@b.c' ), array( 'field_day' => 'Tue', 'field_hours' => '10-4' ) ) );
$check( 'ACF repeater rows', "Times:\n- Day: Mon; Hours: 9-5\n- Day: Tue; Hours: 10-4" === $repeater, $repeater );
$flex = ACF::format( $f( 'blocks', 'flexible_content', array( 'layouts' => array( array( 'name' => 'row', 'sub_fields' => $sub ) ) ) ), array( array( 'acf_fc_layout' => 'row', 'field_day' => 'Wed' ) ) );
$check( 'ACF flexible content', "Blocks:\n- Day: Wed" === $flex, $flex );
$check( 'ACF password never read', '' === ACF::format( $f( 'code', 'password' ), 'secret' ) );
if ( function_exists( 'acf_add_local_field_group' ) && post_type_exists( 'property' ) ) {
	$check( 'never offers ACF password fields', ! in_array( 'door_code', Reader::meta_keys(), true ) && ! in_array( 'door_code', wp_list_pluck( ACF::fields(), 'name' ), true ), Reader::meta_keys() );
}
$check( 'ACF links only to public items', '' === ACF::format( $f( 'link', 'relationship' ), array( $stale ) ) );

/* Shop-wide questions */
$shop = Woo::active();
if ( $shop ) {
	$rupees = function () {
		return 'INR';
	};
	add_filter( 'woocommerce_currency', $rupees );
	$ranges = array(
		'gifts under 500'                 => array( null, 500.0 ),
		'anything below ₹1,500?'          => array( null, 1500.0 ),
		'500 se kam mein kya hai'         => array( null, 500.0 ),
		'५०० रुपये से कम'                 => array( null, 500.0 ),
		'mugs over rs 2k'                 => array( 2000.0, null ),
		'between 300 and 800'             => array( 300.0, 800.0 ),
		'₹800 to ₹300'                    => array( 300.0, 800.0 ),
		'gifts under $20'                 => null,
		'delivered within 3 days?'        => null,
		'within 5 to 8 days'              => null,
		'do you have 3 mugs'              => null,
		'is it under 500 ml'              => null,
		'what are your opening hours'     => null,
	);
	foreach ( $ranges as $text => $range ) {
		$check( "price limit: $text", Woo::price_range( $text ) === $range, Woo::price_range( $text ) );
	}
	$product = function ( $name, $price, $more = array() ) use ( &$made ) {
		$item = new WC_Product_Simple();
		$item->set_props( array_merge( array( 'name' => $name, 'regular_price' => $price, 'status' => 'publish' ), $more ) );
		$made[] = $item->save();
		Indexer::index( $item->get_id() );
		return $item->get_id();
	};
	$cheap  = $product( 'Okapi Pin', '0.02' );
	$sale   = $product( 'Okapi Mug', '0.09', array( 'sale_price' => '0.05' ) );
	$gone   = $product( 'Okapi Lamp', '0.07', array( 'stock_status' => 'outofstock' ) );
	$draft  = $product( 'Okapi Draft', '0.03', array( 'status' => 'draft' ) );
	$locked = $product( 'Okapi Locked', '0.03' );
	$wpdb->update( $wpdb->posts, array( 'post_password' => 'x' ), array( 'ID' => $locked ) ); // Bypasses the save hooks on purpose.
	clean_post_cache( $locked );
	delete_transient( 'wc_products_onsale' );
	$check( 'leaves ordinary questions alone', null === Woo::listing( 'Is the mug dishwasher safe?', array( 'mug' ) ) );
	$list = Woo::listing( 'what is under ₹0.08?', array() );
	$check( 'lists products by price', ! array_diff( array( $cheap, $sale, $gone ), $list['ids'] ), $list );
	$check( 'never lists hidden products', ! array_intersect( array( $draft, $locked ), $list['ids'] ) && false === strpos( $list['text'], 'Locked' ), $list );
	$check( 'marks sold out products', (bool) preg_match( '/Okapi Lamp: [^\n]*, out of stock/', $list['text'] ), $list['text'] );
	$list = Woo::listing( 'What is on sale?', array() );
	$check( 'lists the sale', in_array( $sale, $list['ids'], true ) && ! array_intersect( array( $cheap, $gone ), $list['ids'] ), $list );
	$list = Woo::listing( 'kya hai', array( 'out of stock' ) );
	$check( 'lists sold out products', in_array( $gone, $list['ids'], true ) && ! array_intersect( array( $cheap, $sale ), $list['ids'] ), $list );
	$list = Woo::listing( 'sabse sasta kya hai?', array() );
	$check( 'puts the cheapest first', $cheap === $list['ids'][0], $list );
	$list = Woo::listing( 'anything under ₹0.01?', array() );
	$check( 'says when nothing fits', ! $list['ids'] && false !== strpos( $list['text'], 'there are no products' ) && false !== strpos( $list['text'], 'Okapi Pin' ), $list );
	$check( 'gives the empty list to the AI', 1 === count( Search::shop( array(), '', $list ) ) );
}

/* Chat endpoint, with a stand-in for the platform */
$words = array( 'pangolin' );
$sent = array();
$mode = 'ok';
$mock = function ( $pre, $args, $url ) use ( &$sent, &$mode, &$words ) {
	if ( 0 !== strpos( $url, 'https://platform.test/' ) ) {
		return $pre;
	}
	$sent[] = array( $url, $args );
	if ( 'down' === $mode ) {
		return new WP_Error( 'http_request_failed', 'timeout' );
	}
	if ( 'quota' === $mode ) {
		return array( 'response' => array( 'code' => 429 ), 'body' => '{"error":{"code":"quota_exceeded","message":"Limit used up"}}', 'headers' => array() );
	}
	$body = strpos( $url, 'search-terms' )
		? array( 'kind' => 'question', 'terms' => 'none' === $mode ? array( 'xylophone' ) : $words, 'reply' => 'Not found here.', 'turn' => 't' )
		: array( 'answered' => true, 'answer' => 'Open at **nine**. See [this](https://evil.example/a) or https://evil.example/b <img src=x onerror=alert(1)>', 'used' => array( 1, 77 ) );
	return array( 'response' => array( 'code' => 200 ), 'body' => wp_json_encode( $body ), 'headers' => array() );
};
add_filter( 'pre_http_request', $mock, 10, 3 );
wp_set_current_user( 0 );
$_SERVER['REMOTE_ADDR'] = '203.0.113.9';
$ask = function ( $question, $more = array(), $origin = '' ) {
	$request = new WP_REST_Request( 'POST', '/sitechat/v1/chat' );
	$request->set_body_params( array_merge( array( 'question' => $question ), $more ) );
	if ( $origin ) {
		$request->set_header( 'origin', $origin );
	}
	return rest_do_request( $request );
};
$page = $make( array( 'post_title' => 'Pangolin hours', 'post_content' => '<h2 id="hours">Hours</h2><p>The pangolin house opens at nine.</p>' ) );
Indexer::index( $page );
$reply = $ask( 'When does it open?' );
$data  = $reply->get_data();
$check( 'answers with a source', 200 === $reply->get_status() && 1 === count( $data['sources'] ) && get_permalink( $page ) . '#hours' === $data['sources'][0]['url'], $data );
$check( 'removes foreign links and code', false === strpos( $data['reply'], 'evil' ) && false === strpos( $data['reply'], '<' ), $data['reply'] );
$check( 'keeps the visitor IP private', false === strpos( wp_json_encode( $sent ), '203.0.113.9' ) );
$check( 'stores the chat when allowed', 'When does it open?' === $wpdb->get_var( 'SELECT question FROM ' . DB::table( 'chats' ) . ' ORDER BY id DESC LIMIT 1' ) );
for ( $i = 0; $i < 9; $i++ ) {
	Indexer::index( $make( array( 'post_title' => "पैंगोलिन $i " . str_repeat( '🐾', 170 ), 'post_content' => str_repeat( 'पैंगोलिन ' . str_repeat( '🐾', 50 ) . ' ', 80 ) ) ) );
}
$words = array( 'पैंगोलिन' );
$sent  = array();
update_option( Settings::OPTION, array_merge( Settings::all(), array( 'instructions' => str_repeat( '🐾', 1000 ) ) ) );
$past  = array_fill( 0, 6, array( 'role' => 'user', 'text' => str_repeat( '🐾', 1000 ) ) );
$check( 'answers when everything is long', 200 === $ask( 'पैंगोलिन घर कब खुलता है?', array( 'history' => $past ) )->get_status() );
update_option( Settings::OPTION, array_merge( Settings::all(), array( 'instructions' => '' ) ) );
$size  = strlen( $sent[1][1]['body'] );
$check( 'stays under the 64 KB limit', $size > 50000 && $size <= 64000, $size );
if ( $shop ) {
	$words = array( 'okapi' );
	$sent  = array();
	$data  = $ask( 'okapi under ₹0.08?' )->get_data();
	$parts = json_decode( $sent[1][1]['body'], true )['sections'];
	$check( 'sends the shop list with at most 10 sections', count( $parts ) <= 10 && 1 === count( preg_grep( '/^Checked in the shop just now/', wp_list_pluck( $parts, 'text' ) ) ), $parts );
	$check( 'keeps section ids in order', range( 1, count( $parts ) ) === wp_list_pluck( $parts, 'id' ) );
	remove_filter( 'woocommerce_currency', $rupees );
}
$words = array( 'pangolin' );
$mode  = 'none';
$sent  = array();
$data = $ask( 'Anything about xylophones?' )->get_data();
$check( 'falls back without a second AI call', false === $data['answered'] && 'Not found here.' === $data['reply'] && $data['contact'] && 1 === count( $sent ), $data );
$mode = 'down';
$check( 'stays friendly when the platform is down', 503 === $ask( 'Hello?' )->get_status() );
$mode = 'quota';
$data = $ask( 'Hello?' )->get_data();
$check( 'hides the reason from visitors', '' === $data['detail'] && false === strpos( $data['error'], 'Limit' ), $data );
$mode = 'ok';
$check( 'refuses other origins', 403 === $ask( 'Hi', array(), 'https://other.example' )->get_status() );
$check( 'refuses long questions', 400 === $ask( str_repeat( 'a', 501 ) )->get_status() );
$check( 'refuses empty questions', 400 === $ask( '   ' )->get_status() );
$check( 'index endpoint needs an admin', 401 === rest_do_request( new WP_REST_Request( 'POST', '/sitechat/v1/index' ) )->get_status() );
update_option( Settings::OPTION, array_merge( Settings::all(), array( 'visitor_limit' => 3 ) ) );
$_SERVER['REMOTE_ADDR'] = '203.0.113.' . wp_rand( 10, 250 );
$codes = array();
for ( $i = 0; $i < 5; $i++ ) {
	$_SERVER['HTTP_CF_CONNECTING_IP'] = "198.51.100.$i"; // Must not help a visitor when Cloudflare is not chosen.
	$codes[] = $ask( 'pangolin?' )->get_status();
}
$check( 'limits each visitor', array( 200, 200, 200, 429, 429 ) === $codes, $codes );
update_option( Settings::OPTION, array_merge( Settings::all(), array( 'enabled' => false ) ) );
$check( 'stops when turned off', 503 === $ask( 'Hi' )->get_status() );

/* Settings */
$check( 'refuses plain HTTP', ! Settings::is_safe_platform( 'http://chat.example.com' ) && Settings::is_safe_platform( 'https://chat.example.com' ) && Settings::is_safe_platform( 'http://localhost:3100' ) );
$check( 'picks readable text', '#ffffff' === Widget::text_on( '#0b6e5d' ) && '#111111' === Widget::text_on( '#ffd400' ) );

remove_filter( 'pre_http_request', $mock, 10 );
foreach ( $made as $id ) {
	wp_delete_post( $id, true );
}
$wpdb->query( 'DELETE FROM ' . DB::table( 'chats' ) . " WHERE question IN ('When does it open?','Anything about xylophones?','pangolin?','पैंगोलिन घर कब खुलता है?','okapi under ₹0.08?')" ); // phpcs:ignore
if ( false === $before ) {
	delete_option( Settings::OPTION );
} else {
	update_option( Settings::OPTION, $before );
}
delete_option( SiteChat\Platform::STATUS );
echo "$passed passed, $failed failed\n";
exit( $failed ? 1 : 0 );
