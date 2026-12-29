<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

/** Talks to the SiteChat platform. The Gemini key never reaches this site. */
final class Platform {

	const STATUS = 'sitechat_connection';

	/** Returns the decoded reply or a WP_Error whose code comes from the platform. */
	public static function request( $method, $path, $body = null ) {
		$key = Settings::license_key();
		$url = Settings::platform_url();
		if ( '' === $key ) {
			return new \WP_Error( 'not_connected', __( 'Add your licence key first.', 'sitechat-ai' ) );
		}
		if ( ! Settings::is_safe_platform( $url ) ) {
			return new \WP_Error( 'not_connected', __( 'The platform address must start with https://.', 'sitechat-ai' ) );
		}
		$response = wp_remote_request(
			$url . '/api/v1/' . $path,
			array(
				'method'      => $method,
				'timeout'     => 28,
				'redirection' => 0,
				'headers'     => array(
					'Authorization'   => 'Bearer ' . $key,
					'Content-Type'    => 'application/json',
					'X-SiteChat-Site' => home_url(),
				),
				'body'        => null === $body ? null : wp_json_encode( $body, JSON_UNESCAPED_UNICODE ),
			)
		);
		if ( is_wp_error( $response ) ) {
			return new \WP_Error( 'unreachable', __( 'The SiteChat platform could not be reached.', 'sitechat-ai' ) );
		}
		$data = json_decode( wp_remote_retrieve_body( $response ), true );
		if ( 200 === wp_remote_retrieve_response_code( $response ) && is_array( $data ) ) {
			return $data;
		}
		$code    = isset( $data['error']['code'] ) ? sanitize_key( $data['error']['code'] ) : 'unreachable';
		$message = isset( $data['error']['message'] ) ? sanitize_text_field( $data['error']['message'] ) : __( 'The SiteChat platform gave an unexpected reply.', 'sitechat-ai' );
		return new \WP_Error( $code, $message );
	}

	/** Checks the licence and stores the result for the admin pages. */
	public static function connect() {
		$result = self::request(
			'POST',
			'activate',
			array(
				'site_url'       => home_url(),
				'site_name'      => mb_substr( wp_strip_all_tags( get_bloginfo( 'name' ) ), 0, 200 ),
				'wp_version'     => mb_substr( get_bloginfo( 'version' ), 0, 20 ),
				'plugin_version' => SITECHAT_VERSION,
			)
		);
		$status = is_wp_error( $result )
			? array(
				'ok'    => false,
				'error' => $result->get_error_message(),
			)
			: array_merge( $result, array( 'ok' => true ) );
		$status['checked'] = time();
		update_option( self::STATUS, $status, false );
		return $status;
	}

	public static function status( $max_age = 600 ) {
		$status = get_option( self::STATUS );
		if ( '' === Settings::license_key() ) {
			return array(
				'ok'    => false,
				'error' => __( 'Not connected yet.', 'sitechat-ai' ),
			);
		}
		return is_array( $status ) && $status['checked'] > time() - $max_age ? $status : self::connect();
	}
}
