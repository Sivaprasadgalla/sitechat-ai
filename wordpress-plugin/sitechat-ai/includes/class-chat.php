<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

/** The public chat endpoint and the admin indexing endpoint. */
final class Chat {

	public static function hooks() {
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
	}

	public static function routes() {
		// Public on purpose. It changes nothing on the site, and page caching would make a nonce go stale.
		register_rest_route(
			'sitechat/v1',
			'/chat',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'reply' ),
				'permission_callback' => '__return_true',
				'args'                => array(
					'question' => array(
						'type'     => 'string',
						'required' => true,
					),
					'history'  => array(
						'type'    => 'array',
						'default' => array(),
					),
					'session'  => array(
						'type'    => 'string',
						'default' => '',
					),
				),
			)
		);
		register_rest_route(
			'sitechat/v1',
			'/index',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'index' ),
				'permission_callback' => static function () {
					return current_user_can( 'manage_options' );
				},
				'args'                => array(
					'start' => array(
						'type'    => 'boolean',
						'default' => false,
					),
				),
			)
		);
	}

	public static function index( \WP_REST_Request $request ) {
		if ( $request['start'] ) {
			Indexer::queue_all();
		}
		Indexer::process( 10 );
		return rest_ensure_response( Indexer::counts() );
	}

	public static function reply( \WP_REST_Request $request ) {
		$set   = Settings::all();
		$admin = current_user_can( 'manage_options' );
		if ( ! $set['enabled'] && ! $admin ) {
			return self::problem( 'off', 503 );
		}
		$origin = $request->get_header( 'origin' );
		if ( $origin && wp_parse_url( $origin, PHP_URL_HOST ) !== wp_parse_url( home_url(), PHP_URL_HOST ) && wp_parse_url( $origin, PHP_URL_HOST ) !== wp_parse_url( site_url(), PHP_URL_HOST ) ) {
			return self::problem( 'origin', 403 );
		}
		$question = trim( sanitize_textarea_field( $request['question'] ) );
		if ( '' === $question ) {
			return self::problem( 'empty', 400 );
		}
		if ( mb_strlen( $question ) > $set['max_length'] ) {
			return self::problem( 'long', 400 );
		}
		if ( ! $admin ) {
			$visitor = substr( hash_hmac( 'sha256', self::ip( $set['proxy'] ), wp_salt( 'auth' ) ), 0, 32 );
			if ( ! DB::hit( 'v10:' . $visitor, $set['visitor_limit'], 600 ) || ! DB::hit( 'vday:' . $visitor, $set['visitor_daily'], DAY_IN_SECONDS ) ) {
				return self::problem( 'visitor_limit', 429 );
			}
			if ( ! DB::hit( 'site', $set['site_daily'], DAY_IN_SECONDS ) ) {
				return self::problem( 'busy', 429 );
			}
		}

		$history = array();
		foreach ( array_slice( (array) $request['history'], -6 ) as $item ) {
			if ( is_array( $item ) && isset( $item['role'], $item['text'] ) && is_string( $item['text'] ) && in_array( $item['role'], array( 'user', 'assistant' ), true ) ) {
				$history[] = array(
					'role' => $item['role'],
					'text' => mb_substr( sanitize_textarea_field( $item['text'] ), 0, 1000 ),
				);
			}
		}
		$common = array(
			'question'  => $question,
			'history'   => $history,
			'site_name' => mb_substr( html_entity_decode( get_bloginfo( 'name' ), ENT_QUOTES, 'UTF-8' ), 0, 200 ),
		);
		$found  = Platform::request( 'POST', 'search-terms', $common );
		if ( is_wp_error( $found ) ) {
			return self::platform_problem( $found, $admin );
		}

		$fallback = '' !== $set['fallback'] ? $set['fallback'] : self::text( isset( $found['reply'] ) ? $found['reply'] : '' );
		$kind     = isset( $found['kind'] ) ? $found['kind'] : 'question';
		if ( 'smalltalk' === $kind ) {
			return self::send( $request, $question, self::text( $found['reply'] ), true, array(), false );
		}
		$terms = isset( $found['terms'] ) ? array_filter( (array) $found['terms'], 'is_string' ) : array();
		$rows  = Search::find( $terms, $question );
		if ( 'about' === $kind ) {
			$seen = wp_list_pluck( $rows, 'id' );
			foreach ( Search::about() as $row ) {
				if ( ! in_array( $row->id, $seen, true ) && count( $rows ) < 10 ) {
					$rows[] = $row;
				}
			}
		}
		$list = Woo::active() ? Woo::listing( $question, $terms ) : null;
		if ( $list ) {
			// The best page matches stay first, for questions such as "is delivery free above 999?".
			$merged = array();
			foreach ( array_merge( array_slice( $rows, 0, 4 ), Search::shop( $terms, $question, $list ), array_slice( $rows, 4 ) ) as $row ) {
				$merged[ $row->id ] = $row;
			}
			$rows = array_slice( array_values( $merged ), 0, 10 ); // The platform accepts 10 sections.
		}
		if ( ! $rows ) {
			return self::send( $request, $question, $fallback, false, array(), true );
		}

		$sections = array();
		$live     = array();
		foreach ( $rows as $i => $row ) {
			$id = (int) $row->post_id;
			if ( ! isset( $live[ $id ] ) ) {
				$live[ $id ] = $id && Woo::active() && 'product' === get_post_type( $id ) ? mb_substr( Woo::live( $id ), 0, 3000 ) : '';
			}
			$sections[] = array(
				'id'      => $i + 1,
				'title'   => mb_substr( $row->title, 0, 300 ),
				'heading' => mb_substr( $row->heading, 0, 300 ),
				'text'    => mb_substr( $row->content, 0, 4000 ),
				'live'    => $live[ $id ],
			);
		}
		// The platform refuses requests over 64 KB. Long pages in Hindi and similar scripts can reach that.
		while ( count( $sections ) > 1 && strlen( wp_json_encode( array( $common, $set['instructions'], $sections ), JSON_UNESCAPED_UNICODE ) ) > 60000 ) {
			array_pop( $sections );
		}
		$answer = Platform::request(
			'POST',
			'answer',
			array_merge(
				$common,
				array(
					'turn'         => isset( $found['turn'] ) ? (string) $found['turn'] : '',
					'strict'       => (bool) $set['strict'],
					'instructions' => $set['instructions'],
					'sections'     => $sections,
				)
			)
		);
		if ( is_wp_error( $answer ) ) {
			return self::platform_problem( $answer, $admin );
		}
		if ( empty( $answer['answered'] ) ) {
			return self::send( $request, $question, $fallback, false, array(), true );
		}
		$sources = array();
		foreach ( (array) $answer['used'] as $number ) {
			$row = is_int( $number ) && isset( $rows[ $number - 1 ] ) ? $rows[ $number - 1 ] : null;
			if ( ! $row || isset( $sources[ $row->post_id ] ) || count( $sources ) >= 3 ) {
				continue;
			}
			$id  = (int) $row->post_id;
			$url = $id ? get_permalink( $id ) : home_url( '/' );
			if ( $url && wp_parse_url( $url, PHP_URL_HOST ) === wp_parse_url( home_url(), PHP_URL_HOST ) ) {
				$product        = $id && Woo::active() && 'product' === get_post_type( $id ) ? wc_get_product( $id ) : null;
				$sources[ $id ] = array(
					'title' => $row->title,
					'url'   => '' !== $row->anchor ? $url . '#' . rawurlencode( $row->anchor ) : $url,
					'price' => $product ? Woo::price( $product ) : '',
				);
			}
		}
		return self::send( $request, $question, self::text( $answer['answer'], wp_json_encode( $sections, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) ), true, array_values( $sources ), false );
	}

	/** Plain text only. A web address stays only if it is on this site and was in the page text. */
	private static function text( $text, $context = '' ) {
		$text = preg_replace( '/!?\[([^\]]*)\]\([^)]*\)/u', '$1', wp_strip_all_tags( (string) $text ) );
		$host = wp_parse_url( home_url(), PHP_URL_HOST );
		$text = preg_replace_callback(
			'~(?:https?://|www\.)[^\s<>"\']+~iu',
			static function ( $match ) use ( $context, $host ) {
				$url  = rtrim( $match[0], '.,;:!?)' );
				$tail = substr( $match[0], strlen( $url ) );
				return wp_parse_url( $url, PHP_URL_HOST ) === $host && false !== strpos( $context, $url ) ? $match[0] : $tail;
			},
			$text
		);
		return trim( $text );
	}

	private static function send( $request, $question, $reply, $answered, $sources, $contact ) {
		if ( '' === $reply ) {
			$reply = __( 'I couldn’t find that on this website.', 'sitechat-ai' );
		}
		$set = Settings::all();
		if ( $set['store_chats'] && ! current_user_can( 'manage_options' ) ) {
			DB::log_chat( substr( preg_replace( '/[^a-z0-9-]/i', '', (string) $request['session'] ), 0, 40 ), $question, $reply, $answered );
		}
		return self::uncached(
			array(
				'reply'    => $reply,
				'answered' => $answered,
				'sources'  => $sources,
				'contact'  => $contact,
			),
			200
		);
	}

	private static function platform_problem( \WP_Error $error, $admin ) {
		$code  = $error->get_error_code();
		$group = in_array( $code, array( 'ai_busy', 'rate_limited' ), true ) ? 'busy' : ( 'ai_blocked' === $code ? 'blocked' : 'down' );
		if ( in_array( $code, array( 'invalid_license', 'suspended', 'expired', 'domain_mismatch', 'quota_exceeded', 'ai_misconfigured', 'ai_daily_limit' ), true ) ) {
			delete_option( Platform::STATUS ); // The admin pages check again on their next view.
		}
		// The real reason helps the owner and is never shown to visitors.
		return self::problem( $group, 'busy' === $group ? 429 : 503, $admin ? $error->get_error_message() : '' );
	}

	private static function problem( $code, $status, $detail = '' ) {
		$messages = array(
			'empty'         => __( 'Type a question first.', 'sitechat-ai' ),
			/* translators: %d: number of characters */
			'long'          => sprintf( __( 'Please keep your question under %d characters.', 'sitechat-ai' ), (int) Settings::get( 'max_length' ) ),
			'visitor_limit' => __( 'You’ve asked a lot of questions. Please try again in a while.', 'sitechat-ai' ),
			'busy'          => __( 'The assistant is busy right now. Please try again in a minute.', 'sitechat-ai' ),
			'blocked'       => __( 'I can’t help with that message. Please ask about this website.', 'sitechat-ai' ),
			'down'          => __( 'The assistant isn’t available right now. Please try again later.', 'sitechat-ai' ),
		);
		return self::uncached(
			array(
				'error'   => isset( $messages[ $code ] ) ? $messages[ $code ] : $messages['down'],
				'detail'  => $detail,
				'contact' => ! in_array( $code, array( 'empty', 'long' ), true ),
			),
			$status
		);
	}

	private static function uncached( $data, $status ) {
		return new \WP_REST_Response( $data, $status, array( 'Cache-Control' => 'no-store' ) );
	}

	private static function ip( $proxy ) {
		// phpcs:disable WordPress.Security.ValidatedSanitizedInput
		$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? wp_unslash( $_SERVER['REMOTE_ADDR'] ) : '';
		if ( 'cloudflare' === $proxy && isset( $_SERVER['HTTP_CF_CONNECTING_IP'] ) && filter_var( wp_unslash( $_SERVER['HTTP_CF_CONNECTING_IP'] ), FILTER_VALIDATE_IP ) ) {
			$ip = wp_unslash( $_SERVER['HTTP_CF_CONNECTING_IP'] );
		}
		// phpcs:enable
		if ( filter_var( $ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6 ) ) {
			$ip = bin2hex( substr( (string) inet_pton( $ip ), 0, 8 ) ); // One home connection owns a whole /64.
		}
		return (string) apply_filters( 'sitechat_visitor_ip', $ip );
	}
}
