<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

/** Reads and cleans the plugin settings. */
final class Settings {

	const OPTION = 'sitechat_settings';

	public static function defaults() {
		return array(
			'enabled'          => false,
			'platform_url'     => SITECHAT_DEFAULT_PLATFORM,
			'license_key'      => '',
			'post_types'       => array( 'page', 'post', 'product' ),
			'acf_confirmed'    => false,
			'acf_fields'       => array(),
			'meta_fields'      => array(),
			'name'             => __( 'Website assistant', 'sitechat-ai' ),
			'color'            => '#0b6e5d',
			'position'         => 'right',
			'welcome'          => __( 'Hi! Ask me anything about this website.', 'sitechat-ai' ),
			'suggestions'      => '',
			'notice'           => __( 'Your messages are sent to an AI service to write the answer. Please don’t share personal details.', 'sitechat-ai' ),
			'contact_url'      => '',
			'contact_label'    => __( 'Contact us', 'sitechat-ai' ),
			'fallback'         => '',
			'instructions'     => '',
			'strict'           => false,
			'max_length'       => 500,
			'visitor_limit'    => 10,
			'visitor_daily'    => 50,
			'site_daily'       => 500,
			'proxy'            => '',
			'store_chats'      => false,
			'retention'        => 30,
			'delete_data'      => false,
		);
	}

	public static function all() {
		$saved = get_option( self::OPTION, array() );
		return array_merge( self::defaults(), is_array( $saved ) ? $saved : array() );
	}

	public static function get( $key ) {
		$all = self::all();
		return $all[ $key ];
	}

	public static function license_key() {
		return defined( 'SITECHAT_LICENSE_KEY' ) ? (string) SITECHAT_LICENSE_KEY : (string) self::get( 'license_key' );
	}

	public static function platform_url() {
		return untrailingslashit( defined( 'SITECHAT_PLATFORM_URL' ) ? (string) SITECHAT_PLATFORM_URL : (string) self::get( 'platform_url' ) );
	}

	/** The licence key travels to this address, so plain HTTP is allowed only on a local machine. */
	public static function is_safe_platform( $url ) {
		$host = (string) wp_parse_url( $url, PHP_URL_HOST );
		if ( '' === $host ) {
			return false;
		}
		return 'https' === wp_parse_url( $url, PHP_URL_SCHEME ) || in_array( $host, array( 'localhost', '127.0.0.1' ), true ) || (bool) preg_match( '/\.(test|localhost)$/', $host );
	}

	/** Cleans one settings page and saves it. Returns an error message or an empty string. */
	public static function save( $page, array $in ) {
		$new  = self::all();
		$line = static function ( $key ) use ( $in ) {
			return isset( $in[ $key ] ) && is_scalar( $in[ $key ] ) ? sanitize_text_field( (string) $in[ $key ] ) : '';
		};
		$area = static function ( $key, $max ) use ( $in ) {
			return isset( $in[ $key ] ) && is_scalar( $in[ $key ] ) ? mb_substr( sanitize_textarea_field( (string) $in[ $key ] ), 0, $max ) : '';
		};
		$list = static function ( $key ) use ( $in ) {
			return isset( $in[ $key ] ) && is_array( $in[ $key ] ) ? array_values( array_unique( array_map( 'sanitize_text_field', array_filter( $in[ $key ], 'is_scalar' ) ) ) ) : array();
		};
		$range = static function ( $key, $min, $max ) use ( $in ) {
			return min( $max, max( $min, isset( $in[ $key ] ) && is_scalar( $in[ $key ] ) ? (int) $in[ $key ] : $min ) );
		};
		$error = '';
		switch ( $page ) {
			case 'power':
				$new['enabled'] = ! empty( $in['enabled'] );
				break;
			case 'connection':
				if ( ! defined( 'SITECHAT_PLATFORM_URL' ) ) {
					$url = untrailingslashit( esc_url_raw( $line( 'platform_url' ), array( 'http', 'https' ) ) );
					if ( self::is_safe_platform( $url ) ) {
						$new['platform_url'] = $url;
					} else {
						$error = __( 'The platform address must start with https://.', 'sitechat-ai' );
					}
				}
				$key = $line( 'license_key' );
				if ( '' !== $key ) {
					if ( preg_match( '/^sc_[\w-]{20,100}$/', $key ) ) {
						$new['license_key'] = $key;
					} else {
						$error = __( 'This is not a SiteChat licence key. It starts with sc_.', 'sitechat-ai' );
					}
				}
				break;
			case 'content':
				$new['post_types']  = array_values( array_intersect( $list( 'post_types' ), array_keys( Reader::available_types() ) ) );
				$new['meta_fields'] = array_values( array_intersect( $list( 'meta_fields' ), Reader::meta_keys() ) );
				if ( ACF::active() ) {
					$new['acf_fields']    = array_values( array_intersect( $list( 'acf_fields' ), array_keys( ACF::fields() ) ) );
					$new['acf_confirmed'] = true;
				}
				break;
			case 'appearance':
				$new['name']          = mb_substr( $line( 'name' ), 0, 40 );
				$new['color']         = sanitize_hex_color( $line( 'color' ) ) ? sanitize_hex_color( $line( 'color' ) ) : $new['color'];
				$new['position']      = 'left' === $line( 'position' ) ? 'left' : 'right';
				$new['welcome']       = $area( 'welcome', 300 );
				$new['suggestions']   = implode( "\n", array_slice( array_filter( array_map( 'trim', explode( "\n", $area( 'suggestions', 500 ) ) ) ), 0, 4 ) );
				$new['contact_url']   = esc_url_raw( $line( 'contact_url' ), array( 'http', 'https', 'mailto', 'tel' ) );
				$new['contact_label'] = mb_substr( $line( 'contact_label' ), 0, 40 );
				break;
			case 'behaviour':
				$new['fallback']      = $area( 'fallback', 300 );
				$new['instructions']  = $area( 'instructions', 1000 );
				$new['strict']        = ! empty( $in['strict'] );
				$new['notice']        = $area( 'notice', 400 );
				$new['max_length']    = $range( 'max_length', 50, 1000 );
				$new['visitor_limit'] = $range( 'visitor_limit', 1, 200 );
				$new['visitor_daily'] = $range( 'visitor_daily', 1, 2000 );
				$new['site_daily']    = $range( 'site_daily', 1, 100000 );
				$new['proxy']         = 'cloudflare' === $line( 'proxy' ) ? 'cloudflare' : '';
				$new['store_chats']   = ! empty( $in['store_chats'] );
				$new['retention']     = $range( 'retention', 1, 365 );
				$new['delete_data']   = ! empty( $in['delete_data'] );
				break;
		}
		update_option( self::OPTION, $new );
		return $error;
	}
}
