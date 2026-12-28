<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

// phpcs:disable WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL, WordPress.DB.PreparedSQLPlaceholders, PluginCheck.Security.DirectDB.UnescapedDBParameter -- own tables, fixed names.

/** Keeps the index in step with the site, in small batches. */
final class Indexer {

	const LOCK = 'sitechat_index_lock';

	public static function hooks() {
		add_action( 'save_post', array( __CLASS__, 'on_save' ), 99 );
		add_action( 'deleted_post', array( __CLASS__, 'remove' ) );
		add_action( 'woocommerce_update_product', array( __CLASS__, 'on_save' ) );
		add_action( 'acf/save_post', array( __CLASS__, 'on_acf_save' ), 20 );
		add_action(
			'elementor/editor/after_save',
			static function ( $post_id ) {
				self::on_save( $post_id );
			}
		);
		add_action( 'sitechat_process', array( __CLASS__, 'process' ) );
		add_action( 'sitechat_nightly', array( __CLASS__, 'nightly' ) );
		if ( is_admin() && ! wp_next_scheduled( 'sitechat_nightly' ) ) {
			self::schedule();
		}
	}

	public static function schedule() {
		if ( ! wp_next_scheduled( 'sitechat_nightly' ) ) {
			wp_schedule_event( time() + HOUR_IN_SECONDS, 'daily', 'sitechat_nightly' );
		}
	}

	public static function nightly() {
		self::queue_all();
		DB::clean_up( (int) Settings::get( 'retention' ) );
	}

	public static function on_save( $post_id ) {
		if ( wp_is_post_revision( $post_id ) || wp_is_post_autosave( $post_id ) ) {
			return;
		}
		if ( Reader::is_public( $post_id ) ) {
			self::queue( $post_id );
		} else {
			self::remove( $post_id ); // Unpublished content leaves the index at once.
		}
	}

	public static function on_acf_save( $post_id ) {
		if ( is_numeric( $post_id ) ) {
			self::on_save( (int) $post_id );
		} elseif ( 0 === strpos( (string) $post_id, 'option' ) ) {
			self::queue( 0 );
		}
	}

	/** Post 0 stands for site-wide ACF options. */
	public static function queue( $post_id ) {
		global $wpdb;
		$wpdb->query( $wpdb->prepare( 'REPLACE INTO ' . DB::table( 'queue' ) . ' (post_id, queued_at) VALUES (%d, %d)', $post_id, time() ) );
		self::wake( 0 );
	}

	/** Queues every published item of the chosen types, plus anything indexed earlier. */
	public static function queue_all() {
		global $wpdb;
		$queue    = DB::table( 'queue' );
		$sections = DB::table( 'sections' );
		$types    = Settings::get( 'post_types' );
		if ( $types ) {
			$marks = implode( ',', array_fill( 0, count( $types ), '%s' ) );
			$wpdb->query( $wpdb->prepare( "REPLACE INTO $queue (post_id, queued_at) SELECT ID, %d FROM {$wpdb->posts} WHERE post_status = 'publish' AND post_type IN ($marks)", array_merge( array( time() ), $types ) ) );
		}
		$wpdb->query( $wpdb->prepare( "REPLACE INTO $queue (post_id, queued_at) SELECT DISTINCT post_id, %d FROM $sections", time() ) );
		self::queue( 0 );
	}

	public static function remove( $post_id ) {
		global $wpdb;
		$wpdb->delete( DB::table( 'sections' ), array( 'post_id' => (int) $post_id ) );
		$wpdb->delete( DB::table( 'queue' ), array( 'post_id' => (int) $post_id ) );
	}

	private static function wake( $delay ) {
		if ( ! wp_next_scheduled( 'sitechat_process' ) ) {
			wp_schedule_single_event( time() + $delay, 'sitechat_process' );
		}
	}

	/** Reads up to $max items or 15 seconds' worth, whichever comes first. */
	public static function process( $max = 25 ) {
		global $wpdb;
		$max  = (int) $max > 0 ? (int) $max : 25;
		$lock = (int) get_option( self::LOCK );
		if ( $lock && $lock < time() - 180 ) {
			delete_option( self::LOCK );
		}
		if ( ! add_option( self::LOCK, time(), '', false ) ) {
			return;
		}
		$user = get_current_user_id();
		wp_set_current_user( 0 ); // Read pages as a visitor would.
		$stop  = time() + 15;
		$queue = DB::table( 'queue' );
		try {
			foreach ( $wpdb->get_col( $wpdb->prepare( "SELECT post_id FROM $queue ORDER BY queued_at, post_id LIMIT %d", $max ) ) as $post_id ) {
				// Leave the queue first, so one broken page can't block the rest.
				$wpdb->delete( $queue, array( 'post_id' => (int) $post_id ) );
				try {
					self::index( (int) $post_id );
				} catch ( \Throwable $error ) {
					error_log( 'SiteChat could not read post ' . (int) $post_id . ': ' . $error->getMessage() ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions
				}
				if ( time() >= $stop ) {
					break;
				}
			}
		} finally {
			wp_set_current_user( $user );
			delete_option( self::LOCK );
		}
		if ( self::waiting() ) {
			self::wake( 5 );
		}
	}

	public static function index( $post_id ) {
		global $wpdb;
		$table = DB::table( 'sections' );
		if ( 0 === $post_id ) {
			$title    = get_bloginfo( 'name' );
			$sections = array();
			foreach ( Reader::chunks( ACF::text( 0, true ) ) as $chunk ) {
				$sections[] = Reader::section( __( 'Site information', 'sitechat-ai' ), '', $chunk );
			}
		} else {
			$post = get_post( $post_id );
			if ( ! Reader::is_public( $post ) ) {
				self::remove( $post_id );
				return;
			}
			$title    = html_entity_decode( wp_strip_all_tags( get_the_title( $post ) ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
			$sections = Reader::sections( $post );
		}
		$hash = md5( $title . wp_json_encode( $sections ) );
		if ( $sections && $hash === $wpdb->get_var( $wpdb->prepare( "SELECT hash FROM $table WHERE post_id = %d LIMIT 1", $post_id ) ) ) {
			return;
		}
		$wpdb->query( 'START TRANSACTION' );
		$wpdb->delete( $table, array( 'post_id' => $post_id ) );
		foreach ( $sections as $section ) {
			$wpdb->insert(
				$table,
				array(
					'post_id' => $post_id,
					'title'   => $title,
					'heading' => $section['heading'],
					'anchor'  => mb_substr( $section['anchor'], 0, 190 ),
					'content' => $section['content'],
					'hash'    => $hash,
				)
			);
		}
		$wpdb->query( 'COMMIT' );
	}

	public static function waiting() {
		global $wpdb;
		return (int) $wpdb->get_var( 'SELECT COUNT(*) FROM ' . DB::table( 'queue' ) );
	}

	/** Indexed items and sections. */
	public static function counts() {
		global $wpdb;
		$row = $wpdb->get_row( 'SELECT COUNT(DISTINCT post_id) AS items, COUNT(*) AS sections FROM ' . DB::table( 'sections' ), ARRAY_A );
		return array(
			'items'    => (int) $row['items'],
			'sections' => (int) $row['sections'],
			'waiting'  => self::waiting(),
		);
	}
}
