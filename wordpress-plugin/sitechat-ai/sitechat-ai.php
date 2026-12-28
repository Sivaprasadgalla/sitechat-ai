<?php
/**
 * Plugin Name:       SiteChat AI
 * Description:       Answers visitors' questions from your own pages, products and custom fields, with links to the source.
 * Version:           1.0.0
 * Requires at least: 6.5
 * Requires PHP:      7.4
 * Author:            SiteChat AI
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       sitechat-ai
 *
 * @package SiteChat
 */

defined( 'ABSPATH' ) || exit;

define( 'SITECHAT_VERSION', '1.0.0' );
define( 'SITECHAT_FILE', __FILE__ );
define( 'SITECHAT_DIR', plugin_dir_path( __FILE__ ) );
define( 'SITECHAT_DEFAULT_PLATFORM', 'http://localhost:3100' ); // Replaced by scripts/build-plugin.sh.

spl_autoload_register(
	static function ( $class ) {
		if ( 0 !== strpos( $class, 'SiteChat\\' ) ) {
			return;
		}
		$file = SITECHAT_DIR . 'includes/class-' . strtolower( str_replace( '_', '-', substr( $class, 9 ) ) ) . '.php';
		if ( is_readable( $file ) ) {
			require $file;
		}
	}
);

register_activation_hook( __FILE__, array( 'SiteChat\\Plugin', 'activate' ) );
register_deactivation_hook( __FILE__, array( 'SiteChat\\Plugin', 'deactivate' ) );
add_action( 'plugins_loaded', array( 'SiteChat\\Plugin', 'init' ) );
