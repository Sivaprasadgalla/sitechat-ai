<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

/** WooCommerce products. Price and stock are never stored in the index. */
final class Woo {

	public static function active() {
		return function_exists( 'wc_get_product' );
	}

	public static function sections( $post_id ) {
		$product = wc_get_product( $post_id );
		if ( ! $product ) {
			return array();
		}
		$lines = array( __( 'Product', 'sitechat-ai' ) . ': ' . $product->get_name() );
		$terms = array(
			'product_cat' => __( 'Categories', 'sitechat-ai' ),
			'product_tag' => __( 'Tags', 'sitechat-ai' ),
		);
		foreach ( $terms as $taxonomy => $label ) {
			$names = wp_get_post_terms(
				$post_id,
				$taxonomy,
				array(
					'fields'  => 'names',
					'exclude' => array( (int) get_option( 'default_product_cat' ) ), // "Uncategorized" says nothing.
				)
			);
			if ( ! is_wp_error( $names ) && $names ) {
				$lines[] = $label . ': ' . implode( ', ', $names );
			}
		}
		if ( $product->get_sku() ) {
			$lines[] = 'SKU: ' . $product->get_sku();
		}
		foreach ( $product->get_attributes() as $attribute ) {
			if ( $attribute instanceof \WC_Product_Attribute && ( $attribute->get_visible() || $attribute->get_variation() ) ) {
				$values  = $attribute->is_taxonomy() ? wc_get_product_terms( $post_id, $attribute->get_name(), array( 'fields' => 'names' ) ) : $attribute->get_options();
				$lines[] = wc_attribute_label( $attribute->get_name(), $product ) . ': ' . implode( ', ', $values );
			}
		}
		$short = Reader::plain( $product->get_short_description() );
		if ( '' !== $short ) {
			$lines[] = $short;
		}
		$out = array();
		foreach ( Reader::chunks( implode( "\n", $lines ) ) as $chunk ) {
			$out[] = Reader::section( '', '', $chunk );
		}
		return $out;
	}

	/** Current price and stock, read from the shop at answer time. */
	public static function live( $post_id ) {
		$product = wc_get_product( $post_id );
		if ( ! $product ) {
			return '';
		}
		if ( ! $product->is_type( 'variable' ) ) {
			return self::price_and_stock( $product );
		}
		$lines = array( __( 'Price range', 'sitechat-ai' ) . ': ' . self::price( $product ) );
		foreach ( array_slice( $product->get_visible_children(), 0, 30 ) as $id ) {
			$variation = wc_get_product( $id );
			if ( $variation && $variation->variation_is_visible() ) {
				$lines[] = '- ' . wp_strip_all_tags( wc_get_formatted_variation( $variation, true, true ) ) . '. ' . self::price_and_stock( $variation );
			}
		}
		return implode( "\n", $lines );
	}

	/**
	 * Reads a price limit from a question, such as "gifts under 500" or "500 se kam".
	 * Returns array( lowest, highest ), where null means no limit, or null when there is none.
	 * An amount with a currency counts as the highest price in any language, unless a word says otherwise.
	 */
	public static function price_range( $question ) {
		$text   = mb_strtolower( strtr( $question, array_combine( array( '०', '१', '२', '३', '४', '५', '६', '७', '८', '९' ), range( 0, 9 ) ) ) );
		$symbol = mb_strtolower( html_entity_decode( get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8' ) );
		$money  = array( preg_quote( $symbol, '/' ), '(?<!\p{L})' . preg_quote( strtolower( get_woocommerce_currency() ), '/' ) . '(?!\p{L})' );
		$words  = array(
			'₹' => 'rs\.?|inr|rupees?|rupaye|rupay|rupiya|rupias?|roupies?|रुपये|रुपए|रुपया|रु\.?',
			'$' => 'usd|dollars?|dólares|bucks',
			'€' => 'eur|euros?',
			'£' => 'gbp|pounds?|quid',
		);
		foreach ( $words as $sign => $names ) {
			$names = '(?<!\p{L})(?:' . $names . ')(?![\p{L}\p{M}])';
			if ( false !== strpos( $symbol, $sign ) ) {
				$money[] = $names;
			} elseif ( preg_match( '/' . preg_quote( $sign, '/' ) . '|' . $names . '/u', $text ) ) {
				return null; // Another currency can't be compared with the shop's prices.
			}
		}
		$money  = '(?:' . implode( '|', array_filter( $money, 'strlen' ) ) . ')';
		$amount = "(?<![\\p{L}\\p{N}.,])($money\\s*)?(\\d+(?:[.,]\\d+)*)(k(?!\\p{L}))?(\\s*$money)?";

		if ( preg_match( "/(between\\s+)?$amount\\s*(?:-|–|to|and|se|से|y|a)\\s*$amount/u", $text, $m ) && ( $m[1] . $m[2] . ( isset( $m[5] ) ? $m[5] : '' ) . ( isset( $m[6] ) ? $m[6] : '' ) . ( isset( $m[9] ) ? $m[9] : '' ) ) !== '' ) {
			$ends = array( self::number( $m[3], $m[4] ), self::number( $m[7], isset( $m[8] ) ? $m[8] : '' ) );
			return array( min( $ends ), max( $ends ) );
		}
		if ( ! preg_match_all( "/$amount/u", $text, $all, PREG_SET_ORDER | PREG_OFFSET_CAPTURE ) ) {
			return null;
		}
		foreach ( $all as $m ) {
			$before = substr( $text, 0, $m[0][1] );
			$after  = substr( $text, $m[0][1] + strlen( $m[0][0] ) );
			$value  = self::number( $m[2][0], isset( $m[3] ) ? $m[3][0] : '' );
			$marked = ( isset( $m[1] ) && '' !== $m[1][0] ) || ( isset( $m[4] ) && '' !== $m[4][0] );
			$most   = preg_match( '/(?:under|below|less than|cheaper than|(?:no|not) more than|up ?to|within|max(?:imum)?|budget(?: of| is)?)\s*$/u', $before )
				|| preg_match( '/^\s*(?:or less|or under|max|budget|tak|se kam|se ni?ee?che|ke (?:andar|under|ni?ee?che)|तक|से कम|के (?:अंदर|अन्दर|नीचे))(?![\p{L}\p{M}])/u', $after );
			$least  = ! $most && ( preg_match( '/(?:over|above|more than|at least|min(?:imum)?|starting (?:at|from)|m[aá]s de)\s*$/u', $before )
				|| preg_match( '/^\s*(?:\+|or more|and above|(?:se (?:zyada|jyada|upar)|से (?:ज़्यादा|ज्यादा|ऊपर))(?![\p{L}\p{M}]))/u', $after ) );
			if ( $marked && $value > 0 ) {
				return $least ? array( $value, null ) : array( null, $value );
			}
			// Without a currency, "within 3 days" is not a price.
			if ( $most && $value > 0 && ! preg_match( '/^(?:\s*(?:-|–|to)\s*\d+)?\s*-?(?:%|(?:percent|minutes?|hours?|days?|din|weeks?|months?|years?|working|business|pieces?|pcs|units?|items?|people|kgs?|g|grams?|ml|l|lit(?:er|re)s?|km|cm|mm|m|inch(?:es)?|दिन)(?![\p{L}\p{M}]))/u', $after ) ) {
				return array( null, $value );
			}
		}
		return null;
	}

	private static function number( $digits, $thousand ) {
		$point  = wc_get_price_decimal_separator();
		$digits = str_replace( ',' === $point ? '.' : ',', '', $digits );
		return (float) str_replace( ',', '.', $digits ) * ( '' === $thousand ? 1 : 1000 );
	}

	/**
	 * Questions about the shop as a whole, such as "what's on sale?", need every product and not the few
	 * that match the words. Returns null for other questions, or array( 'ids' => products, 'text' => list ).
	 * The words come from the visitor and from the platform, which turns other languages into English.
	 */
	public static function listing( $question, array $terms ) {
		$text    = mb_strtolower( $question . ' | ' . implode( ' | ', $terms ) );
		$range   = self::price_range( $question );
		$asks    = array(
			'sale'     => 'on sale|(?:any|all|current|special|what|which|today\S*|your|the) (?:sales?|offers?|deals?|discounts?)(?!\p{L})|sale (?:items|products)|reduced|marked down|(?:sale|offer|discount) (?:hai|chal|me)|सेल|ऑफ़?र|en oferta|rebajad|rebajas',
			'sold_out' => 'out[ -]of[ -]stock|sold[ -]?out|stock (?:khatam|nahi)|स्टॉक (?:में नहीं|खत्म|ख़त्म)|आउट ऑफ|agotad',
			'cheapest' => 'cheapest|lowest[ -]pric|least expensive|most affordable|sabse sast|सबसे सस्त|m[aá]s barat',
			'dearest'  => 'most expensive|highest[ -]pric|costliest|priciest|sabse (?:mehe?ng|mahang)|सबसे (?:महंग|महँग|मंहग)|m[aá]s car[oa](?!\p{L})',
			'popular'  => 'best[ -]?sell|most popular|top[ -]sell|sabse (?:zyada|jyada) bik|m[aá]s vendid',
			'all'      => '(?:all|list)(?: of)?(?: your| the| available)? products|(?:what|which) products do|product list',
		);
		foreach ( $asks as $name => $words ) {
			$asks[ $name ] = (bool) preg_match( '/(?<!\p{L})(?:' . $words . ')/u', $text );
		}
		return $range || array_filter( $asks ) ? self::products( $range ? $range : array( null, null ), $asks ) : null;
	}

	/** Reads the matching products from the shop now. The text is for the AI, so it stays in English. */
	private static function products( array $range, array $asks ) {
		global $wpdb;
		list( $min, $max ) = $range;
		$lookup = $wpdb->prefix . 'wc_product_meta_lookup';
		$base   = "p.post_type = 'product' AND p.post_status = 'publish' AND EXISTS (SELECT 1 FROM " . DB::table( 'sections' ) . ' s WHERE s.post_id = p.ID)';
		$where  = array( $base );
		$args   = array();
		$about  = array();
		if ( null !== $min || null !== $max || $asks['cheapest'] || $asks['dearest'] ) {
			$where[] = 'l.max_price > 0';
		}
		if ( null !== $max ) {
			$where[] = 'l.min_price <= %f';
			$args[]  = $max;
			$about[] = 'cost ' . Reader::plain( wc_price( $max ) ) . ' or less';
		}
		if ( null !== $min ) {
			$where[] = 'l.max_price >= %f';
			$args[]  = $min;
			$about[] = 'cost ' . Reader::plain( wc_price( $min ) ) . ' or more';
		}
		if ( $asks['sale'] ) {
			$where[] = 'p.ID IN (' . implode( ',', array_map( 'intval', array_merge( array( 0 ), wc_get_product_ids_on_sale() ) ) ) . ')';
			$about[] = 'are on sale';
		}
		if ( $asks['sold_out'] ) {
			$where[] = "(l.stock_status = 'outofstock' OR EXISTS (SELECT 1 FROM {$wpdb->posts} v JOIN $lookup vl ON vl.product_id = v.ID WHERE v.post_parent = p.ID AND v.post_type = 'product_variation' AND v.post_status = 'publish' AND vl.stock_status = 'outofstock'))";
			$about[] = 'are out of stock, fully or in some options';
		}
		$order = "l.stock_status = 'outofstock', l.total_sales DESC, l.min_price";
		$sort  = '';
		if ( $asks['cheapest'] ) {
			$order = 'l.min_price';
			$sort  = ', lowest price first';
		} elseif ( $asks['dearest'] ) {
			$order = 'l.max_price DESC';
			$sort  = ', highest price first';
		} elseif ( $asks['popular'] ) {
			$where[] = 'l.total_sales > 0';
			$about[] = 'have sold';
			$order   = 'l.total_sales DESC';
			$sort    = ', best sellers first';
		}
		// phpcs:disable WordPress.DB -- fixed text and whole numbers only, every other value goes through prepare().
		$from = "SELECT p.ID FROM $lookup l JOIN {$wpdb->posts} p ON p.ID = l.product_id WHERE ";
		$sql  = $from . implode( ' AND ', $where ) . " ORDER BY $order, p.ID LIMIT 100";
		$all  = $wpdb->get_col( $args ? $wpdb->prepare( $sql, $args ) : $sql );
		// phpcs:enable

		$ids   = array();
		$lines = array();
		$more  = false;
		foreach ( array_map( 'intval', $all ) as $id ) {
			$product = Reader::is_public( $id ) ? wc_get_product( $id ) : null;
			// The table holds prices as typed in. Visitors may see them with tax.
			if ( ! $product || ( null !== $max && wc_tax_enabled() && wc_get_price_to_display( $product ) > $max ) ) {
				continue;
			}
			if ( count( $lines ) >= 20 ) {
				$more = true;
				break;
			}
			$ids[]   = $id;
			$lines[] = self::line( $product, $asks['sold_out'] );
		}
		$what = 'products' . ( $about ? ' that ' . implode( ' and ', $about ) : '' );
		if ( ! $lines && $asks['popular'] ) {
			return null; // Visitors needn't hear that nothing has sold yet.
		}
		if ( ! $lines ) {
			$text = "Checked in the shop just now: there are no $what.";
			if ( null !== $max && null === $min ) {
				$low   = (int) $wpdb->get_var( $from . "$base AND l.max_price > 0 ORDER BY l.min_price, p.ID LIMIT 1" ); // phpcs:ignore WordPress.DB
				$low   = $low && Reader::is_public( $low ) ? wc_get_product( $low ) : null;
				$text .= $low ? ' The lowest-priced product is ' . self::line( $low, false ) . '.' : '';
			}
			return array(
				'ids'  => array(),
				'text' => $text,
			);
		}
		return array(
			'ids'  => $ids,
			'text' => 'Checked in the shop just now. ' . ( $more ? 'The first 20 (there are more)' : 'Complete list' ) . " of $what$sort:\n- " . implode( "\n- ", $lines ),
		);
	}

	private static function line( \WC_Product $product, $options ) {
		$price = self::price( $product );
		$text  = $product->get_name() . ( '' === $price ? '' : ': ' . $price );
		if ( ! $product->is_in_stock() ) {
			return $text . ', out of stock';
		}
		$gone = array();
		foreach ( $options && $product->is_type( 'variable' ) ? array_slice( $product->get_visible_children(), 0, 30 ) : array() as $id ) {
			$variation = wc_get_product( $id );
			if ( $variation && ! $variation->is_in_stock() ) {
				$gone[] = wp_strip_all_tags( wc_get_formatted_variation( $variation, true, true ) );
			}
		}
		return $text . ( $gone ? ', out of stock only in ' . implode( '; ', $gone ) : '' );
	}

	public static function price( \WC_Product $product ) {
		if ( $product->is_type( array( 'variable', 'grouped' ) ) ) {
			$html = preg_replace( '#<span class="screen-reader-text">.*?</span>#s', '', $product->get_price_html() );
			return Reader::plain( $html );
		}
		return '' === $product->get_price() ? '' : Reader::plain( wc_price( wc_get_price_to_display( $product ) ) );
	}

	private static function price_and_stock( \WC_Product $product ) {
		$price = self::price( $product );
		$text  = '' === $price ? __( 'No price is shown online.', 'sitechat-ai' ) : __( 'Price', 'sitechat-ai' ) . ': ' . $price;
		if ( '' !== $price && $product->is_on_sale() && '' !== $product->get_regular_price() ) {
			$regular = wc_get_price_to_display( $product, array( 'price' => $product->get_regular_price() ) );
			/* translators: %s: regular price */
			$text .= ' (' . sprintf( __( 'on sale, regular price %s', 'sitechat-ai' ), Reader::plain( wc_price( $regular ) ) ) . ')';
		}
		$stock = $product->get_availability();
		$stock = isset( $stock['availability'] ) ? wp_strip_all_tags( $stock['availability'] ) : '';
		if ( '' === $stock ) {
			$stock = $product->is_in_stock() ? __( 'In stock', 'sitechat-ai' ) : __( 'Out of stock', 'sitechat-ai' );
		}
		return $text . '. ' . __( 'Stock', 'sitechat-ai' ) . ': ' . $stock . '.';
	}
}
