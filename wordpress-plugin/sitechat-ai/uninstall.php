<?php
/**
 * Removes the plugin's data, only when the owner asked for that in the settings.
 *
 * @package SiteChat
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

/** Cleans one site. */
function sitechat_uninstall_site() {
	global $wpdb;
	$settings = get_option( 'sitechat_settings' );
	if ( ! is_array( $settings ) || empty( $settings['delete_data'] ) ) {
		return;
	}
	foreach ( array( 'sections', 'queue', 'limits', 'chats' ) as $table ) {
		$wpdb->query( "DROP TABLE IF EXISTS {$wpdb->prefix}sitechat_$table" ); // phpcs:ignore WordPress.DB, PluginCheck.Security.DirectDB
	}
	foreach ( array( 'sitechat_settings', 'sitechat_connection', 'sitechat_db_version', 'sitechat_index_lock' ) as $option ) {
		delete_option( $option );
	}
	delete_transient( 'sitechat_release' );
	delete_post_meta_by_key( '_sitechat_exclude' );
}

if ( is_multisite() ) {
	foreach ( get_sites( array( 'fields' => 'ids', 'number' => 0 ) ) as $sitechat_site ) {
		switch_to_blog( $sitechat_site );
		sitechat_uninstall_site();
		restore_current_blog();
	}
} else {
	sitechat_uninstall_site();
}
