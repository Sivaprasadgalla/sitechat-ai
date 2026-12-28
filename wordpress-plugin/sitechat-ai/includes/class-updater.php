<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

/** Offers new versions from the SiteChat platform on the normal Plugins screen. */
final class Updater {

	const CACHE = 'sitechat_release';

	public static function hooks() {
		add_filter( 'pre_set_site_transient_update_plugins', array( __CLASS__, 'offer' ) );
		add_filter( 'plugins_api', array( __CLASS__, 'details' ), 10, 3 );
	}

	private static function release() {
		$release = get_transient( self::CACHE );
		if ( ! is_array( $release ) ) {
			$release = Platform::request( 'GET', 'plugin' );
			$valid   = is_array( $release ) && isset( $release['version'], $release['package'] )
				&& wp_parse_url( $release['package'], PHP_URL_HOST ) === wp_parse_url( Settings::platform_url(), PHP_URL_HOST )
				&& Settings::is_safe_platform( $release['package'] );
			$release = $valid ? $release : array();
			set_transient( self::CACHE, $release, $valid ? 12 * HOUR_IN_SECONDS : HOUR_IN_SECONDS );
		}
		return $release;
	}

	private static function info( $release ) {
		return (object) array(
			'id'           => 'sitechat-ai',
			'slug'         => 'sitechat-ai',
			'plugin'       => plugin_basename( SITECHAT_FILE ),
			'name'         => 'SiteChat AI',
			'version'      => $release['version'],
			'new_version'  => $release['version'],
			'package'      => $release['package'],
			'url'          => Settings::platform_url(),
			'requires'     => isset( $release['requires'] ) ? $release['requires'] : '6.5',
			'requires_php' => isset( $release['requires_php'] ) ? $release['requires_php'] : '7.4',
			'tested'       => isset( $release['tested'] ) ? $release['tested'] : '',
			'sections'     => array( 'description' => __( 'Answers visitors’ questions from your own website content.', 'sitechat-ai' ) ),
		);
	}

	public static function offer( $updates ) {
		$release = is_object( $updates ) && '' !== Settings::license_key() ? self::release() : array();
		if ( $release ) {
			$list = version_compare( $release['version'], SITECHAT_VERSION, '>' ) ? 'response' : 'no_update';
			$updates->{$list}[ plugin_basename( SITECHAT_FILE ) ] = self::info( $release );
		}
		return $updates;
	}

	public static function details( $result, $action, $args ) {
		$release = 'plugin_information' === $action && isset( $args->slug ) && 'sitechat-ai' === $args->slug ? self::release() : array();
		return $release ? self::info( $release ) : $result;
	}
}
