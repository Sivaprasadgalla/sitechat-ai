<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

// phpcs:disable WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared, PluginCheck.Security.DirectDB.UnescapedDBParameter -- own tables, fixed names.

/** The plugin's own tables. */
final class DB {

	const VERSION = '1';

	public static function table( $name ) {
		global $wpdb;
		return $wpdb->prefix . 'sitechat_' . $name;
	}

	public static function install() {
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		$charset  = $wpdb->get_charset_collate();
		$sections = self::table( 'sections' );
		$queue    = self::table( 'queue' );
		$limits   = self::table( 'limits' );
		$chats    = self::table( 'chats' );
		dbDelta(
			"CREATE TABLE $sections (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			post_id bigint(20) unsigned NOT NULL DEFAULT 0,
			title text NOT NULL,
			heading text NOT NULL,
			anchor varchar(190) NOT NULL DEFAULT '',
			content mediumtext NOT NULL,
			hash char(32) NOT NULL DEFAULT '',
			PRIMARY KEY  (id),
			KEY post_id (post_id)
			) $charset;"
		);
		dbDelta(
			"CREATE TABLE $queue (
			post_id bigint(20) unsigned NOT NULL,
			queued_at int(10) unsigned NOT NULL DEFAULT 0,
			PRIMARY KEY  (post_id)
			) $charset;"
		);
		dbDelta(
			"CREATE TABLE $limits (
			bucket varchar(120) NOT NULL,
			hits int(10) unsigned NOT NULL DEFAULT 0,
			expires_at int(10) unsigned NOT NULL DEFAULT 0,
			PRIMARY KEY  (bucket),
			KEY expires_at (expires_at)
			) $charset;"
		);
		dbDelta(
			"CREATE TABLE $chats (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			session varchar(40) NOT NULL DEFAULT '',
			question text NOT NULL,
			answer text NOT NULL,
			answered tinyint(1) NOT NULL DEFAULT 0,
			created_at datetime NOT NULL,
			PRIMARY KEY  (id),
			KEY created_at (created_at)
			) $charset;"
		);
		update_option( 'sitechat_db_version', self::VERSION, false );
	}

	/** Counts one hit in a fixed window. A single statement, so parallel requests can't slip past. */
	public static function hit( $name, $limit, $seconds ) {
		global $wpdb;
		$table  = self::table( 'limits' );
		$window = (int) floor( time() / $seconds );
		$bucket = $name . ':' . $window;
		$wpdb->query( $wpdb->prepare( "INSERT INTO $table (bucket, hits, expires_at) VALUES (%s, 1, %d) ON DUPLICATE KEY UPDATE hits = hits + 1", $bucket, ( $window + 1 ) * $seconds ) );
		return (int) $wpdb->get_var( $wpdb->prepare( "SELECT hits FROM $table WHERE bucket = %s", $bucket ) ) <= $limit;
	}

	public static function log_chat( $session, $question, $answer, $answered ) {
		global $wpdb;
		$wpdb->insert(
			self::table( 'chats' ),
			array(
				'session'    => $session,
				'question'   => $question,
				'answer'     => $answer,
				'answered'   => $answered ? 1 : 0,
				'created_at' => current_time( 'mysql', true ),
			)
		);
	}

	public static function clean_up( $retention_days ) {
		global $wpdb;
		$chats  = self::table( 'chats' );
		$limits = self::table( 'limits' );
		$wpdb->query( $wpdb->prepare( "DELETE FROM $chats WHERE created_at < %s", gmdate( 'Y-m-d H:i:s', time() - $retention_days * DAY_IN_SECONDS ) ) );
		$wpdb->query( $wpdb->prepare( "DELETE FROM $limits WHERE expires_at < %d", time() ) );
	}
}
