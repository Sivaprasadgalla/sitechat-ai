<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

/** Starts every part of the plugin. */
final class Plugin {

	public static function activate() {
		DB::install();
		Indexer::schedule();
		Indexer::queue_all();
	}

	public static function deactivate() {
		foreach ( array( 'sitechat_process', 'sitechat_nightly' ) as $hook ) {
			wp_clear_scheduled_hook( $hook );
		}
	}

	public static function init() {
		if ( get_option( 'sitechat_db_version' ) !== DB::VERSION ) {
			DB::install();
		}
		Indexer::hooks();
		Chat::hooks();
		Widget::hooks();
		Updater::hooks();
		if ( is_admin() ) {
			Admin::hooks();
		}
		add_action(
			'before_woocommerce_init',
			static function () {
				if ( class_exists( '\Automattic\WooCommerce\Utilities\FeaturesUtil' ) ) {
					\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility( 'custom_order_tables', SITECHAT_FILE, true );
				}
			}
		);
	}
}
