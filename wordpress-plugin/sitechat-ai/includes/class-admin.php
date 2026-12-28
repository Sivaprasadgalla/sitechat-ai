<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

/** The SiteChat AI pages in the WordPress admin. */
final class Admin {

	private static function pages() {
		return array(
			'overview'   => __( 'Overview', 'sitechat-ai' ),
			'content'    => __( 'Content', 'sitechat-ai' ),
			'appearance' => __( 'Appearance', 'sitechat-ai' ),
			'behaviour'  => __( 'Behaviour', 'sitechat-ai' ),
			'chats'      => __( 'Chats', 'sitechat-ai' ),
			'connection' => __( 'Connection', 'sitechat-ai' ),
		);
	}

	private static function slug( $page ) {
		return 'overview' === $page ? 'sitechat-ai' : 'sitechat-ai-' . $page;
	}

	private static function url( $page, $args = array() ) {
		return add_query_arg( array_merge( array( 'page' => self::slug( $page ) ), $args ), admin_url( 'admin.php' ) );
	}

	public static function hooks() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_post_sitechat_save', array( __CLASS__, 'save' ) );
		add_action( 'admin_post_sitechat_clear_chats', array( __CLASS__, 'clear_chats' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'assets' ) );
		add_action( 'add_meta_boxes', array( __CLASS__, 'meta_box' ) );
		add_action( 'save_post', array( __CLASS__, 'save_meta_box' ), 10 );
		add_action( 'admin_init', array( __CLASS__, 'privacy_text' ) );
		add_filter(
			'plugin_action_links_' . plugin_basename( SITECHAT_FILE ),
			static function ( $links ) {
				array_unshift( $links, '<a href="' . esc_url( self::url( 'overview' ) ) . '">' . esc_html__( 'Settings', 'sitechat-ai' ) . '</a>' );
				return $links;
			}
		);
	}

	public static function menu() {
		add_menu_page( 'SiteChat AI', 'SiteChat AI', 'manage_options', 'sitechat-ai', array( __CLASS__, 'render' ), 'dashicons-format-chat', 58 );
		foreach ( self::pages() as $page => $label ) {
			add_submenu_page( 'sitechat-ai', $label . ' · SiteChat AI', $label, 'manage_options', self::slug( $page ), array( __CLASS__, 'render' ) );
		}
	}

	private static function current() {
		$slug = isset( $_GET['page'] ) ? sanitize_key( $_GET['page'] ) : ''; // phpcs:ignore WordPress.Security.NonceVerification
		foreach ( array_keys( self::pages() ) as $page ) {
			if ( self::slug( $page ) === $slug ) {
				return $page;
			}
		}
		return '';
	}

	public static function assets() {
		$page = self::current();
		if ( ! $page ) {
			return;
		}
		wp_enqueue_style( 'sitechat-admin', plugins_url( 'assets/admin.css', SITECHAT_FILE ), array(), SITECHAT_VERSION );
		wp_enqueue_script( 'sitechat-admin', plugins_url( 'assets/admin.js', SITECHAT_FILE ), array( 'wp-api-fetch', 'wp-i18n' ), SITECHAT_VERSION, true );
		if ( in_array( $page, array( 'overview', 'appearance' ), true ) && '' !== Settings::license_key() ) {
			Widget::enqueue( true );
		}
	}

	public static function save() {
		$page = isset( $_POST['sitechat_page'] ) ? sanitize_key( $_POST['sitechat_page'] ) : '';
		check_admin_referer( 'sitechat_save_' . $page );
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You can’t change these settings.', 'sitechat-ai' ), '', 403 );
		}
		$input = isset( $_POST['sitechat'] ) && is_array( $_POST['sitechat'] ) ? wp_unslash( $_POST['sitechat'] ) : array(); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- each value is cleaned in Settings::save().
		$error = Settings::save( $page, $input );
		if ( 'connection' === $page && ! $error ) {
			$status = Platform::connect();
			$error  = $status['ok'] ? '' : $status['error'];
		}
		if ( 'content' === $page ) {
			Indexer::queue_all();
		}
		if ( $error ) {
			set_transient( 'sitechat_error_' . get_current_user_id(), $error, 60 );
		}
		$target = 'power' === $page ? 'overview' : $page;
		wp_safe_redirect( self::url( $target, array_filter( array( 'saved' => $error ? '' : '1', 'index' => 'content' === $page ? '1' : '' ) ) ) );
		exit;
	}

	public static function clear_chats() {
		check_admin_referer( 'sitechat_clear_chats' );
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You can’t delete chats.', 'sitechat-ai' ), '', 403 );
		}
		global $wpdb;
		$wpdb->query( 'DELETE FROM ' . DB::table( 'chats' ) ); // phpcs:ignore WordPress.DB, PluginCheck.Security.DirectDB
		wp_safe_redirect( self::url( 'chats' ) );
		exit;
	}

	public static function render() {
		$page = self::current();
		echo '<div class="wrap sitechat"><h1>' . esc_html( self::pages()[ $page ] ) . '</h1>';
		$error = get_transient( 'sitechat_error_' . get_current_user_id() );
		if ( $error ) {
			delete_transient( 'sitechat_error_' . get_current_user_id() );
			echo '<div class="notice notice-error"><p>' . esc_html( $error ) . '</p></div>';
		} elseif ( isset( $_GET['saved'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( 'Changes saved.', 'sitechat-ai' ) . '</p></div>';
		}
		call_user_func( array( __CLASS__, 'page_' . $page ) );
		echo '</div>';
	}

	/* ---------- Form helpers ---------- */

	private static function open( $page ) {
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '"><input type="hidden" name="action" value="sitechat_save"><input type="hidden" name="sitechat_page" value="' . esc_attr( $page ) . '">';
		wp_nonce_field( 'sitechat_save_' . $page );
	}

	private static function row( $key, $label, $field, $note = '' ) {
		echo '<tr><th scope="row"><label for="sc-' . esc_attr( $key ) . '">' . esc_html( $label ) . '</label></th><td>';
		echo $field; // phpcs:ignore WordPress.Security.EscapeOutput -- built from escaped parts below.
		if ( $note ) {
			echo '<p class="description">' . esc_html( $note ) . '</p>';
		}
		echo '</td></tr>';
	}

	private static function input( $key, $type = 'text', $attributes = '' ) {
		return '<input type="' . esc_attr( $type ) . '" id="sc-' . esc_attr( $key ) . '" name="sitechat[' . esc_attr( $key ) . ']" value="' . esc_attr( Settings::get( $key ) ) . '" class="' . ( 'number' === $type ? 'small-text' : 'regular-text' ) . '" ' . $attributes . '>';
	}

	private static function area( $key, $rows = 3 ) {
		return '<textarea id="sc-' . esc_attr( $key ) . '" name="sitechat[' . esc_attr( $key ) . ']" rows="' . (int) $rows . '" class="large-text">' . esc_textarea( Settings::get( $key ) ) . '</textarea>';
	}

	private static function check( $key, $label ) {
		return '<label><input type="checkbox" id="sc-' . esc_attr( $key ) . '" name="sitechat[' . esc_attr( $key ) . ']" value="1" ' . checked( Settings::get( $key ), true, false ) . '> ' . esc_html( $label ) . '</label>';
	}

	private static function tick( $group, $value, $label, $on, $note = '', $class = '' ) {
		echo '<label class="sitechat-tick"><input type="checkbox" class="' . esc_attr( $class ) . '" name="sitechat[' . esc_attr( $group ) . '][]" value="' . esc_attr( $value ) . '" ' . checked( $on, true, false ) . '> <span>' . esc_html( $label );
		if ( $note ) {
			echo ' <em>' . esc_html( $note ) . '</em>';
		}
		echo '</span></label>';
	}

	/* ---------- Pages ---------- */

	private static function page_overview() {
		$status  = Platform::status();
		$counts  = Indexer::counts();
		$enabled = Settings::get( 'enabled' );
		$acf     = ACF::active() && ACF::fields() && ! Settings::get( 'acf_confirmed' );
		$steps   = array(
			array( $status['ok'], __( 'Connect this website', 'sitechat-ai' ), $status['ok'] ? $status['client'] : $status['error'], 'connection' ),
			array( $counts['items'] > 0, __( 'Choose what the chat can read', 'sitechat-ai' ), $counts['items'] ? self::counts_text( $counts ) : __( 'Nothing has been read yet.', 'sitechat-ai' ), 'content' ),
		);
		if ( ACF::active() && ACF::fields() ) {
			$steps[] = array( ! $acf, __( 'Confirm the ACF fields', 'sitechat-ai' ), $acf ? __( 'No ACF field is read until you confirm the list.', 'sitechat-ai' ) : __( 'Confirmed.', 'sitechat-ai' ), 'content' );
		}
		echo '<div class="sitechat-power ' . ( $enabled ? 'is-on' : '' ) . '"><div><h2>' . esc_html( $enabled ? __( 'The chat is on', 'sitechat-ai' ) : __( 'The chat is off', 'sitechat-ai' ) ) . '</h2><p>' . esc_html( $enabled ? __( 'Visitors can see it on every page.', 'sitechat-ai' ) : __( 'Visitors can’t see it. You can test it with the button in the corner of this page.', 'sitechat-ai' ) ) . '</p></div>';
		self::open( 'power' );
		if ( ! $enabled ) {
			echo '<input type="hidden" name="sitechat[enabled]" value="1">';
		}
		echo '<button class="button button-hero ' . ( $enabled ? '' : 'button-primary' ) . '" ' . disabled( ! $enabled && ! $status['ok'], true, false ) . '>' . esc_html( $enabled ? __( 'Turn off', 'sitechat-ai' ) : __( 'Turn on', 'sitechat-ai' ) ) . '</button></form></div>';

		echo '<h2>' . esc_html__( 'Setup', 'sitechat-ai' ) . '</h2><ul class="sitechat-steps">';
		foreach ( $steps as $step ) {
			echo '<li><span class="dashicons ' . ( $step[0] ? 'dashicons-yes-alt' : 'dashicons-marker' ) . '" aria-hidden="true"></span><div><a href="' . esc_url( self::url( $step[3] ) ) . '">' . esc_html( $step[1] ) . '</a><span class="screen-reader-text">' . esc_html( $step[0] ? __( 'Done', 'sitechat-ai' ) : __( 'To do', 'sitechat-ai' ) ) . '</span><p>' . esc_html( $step[2] ) . '</p></div></li>';
		}
		echo '</ul>';
		if ( $status['ok'] ) {
			$limit = max( 1, (int) $status['monthly_limit'] );
			$used  = (int) $status['used_this_month'];
			echo '<h2>' . esc_html__( 'Questions this month', 'sitechat-ai' ) . '</h2><div class="sitechat-card"><p>';
			/* translators: 1: questions used, 2: monthly limit */
			echo esc_html( sprintf( __( '%1$s of %2$s used', 'sitechat-ai' ), number_format_i18n( $used ), number_format_i18n( $status['monthly_limit'] ) ) );
			echo '</p><progress max="' . esc_attr( $limit ) . '" value="' . esc_attr( min( $used, $limit ) ) . '"></progress><p class="description">' . esc_html__( 'Updated every ten minutes. Your provider sets the limit.', 'sitechat-ai' ) . '</p></div>';
		}
	}

	private static function counts_text( $counts ) {
		/* translators: 1: number of pages and other items, 2: number of sections */
		$text = sprintf( __( '%1$s items read, in %2$s sections.', 'sitechat-ai' ), number_format_i18n( $counts['items'] ), number_format_i18n( $counts['sections'] ) );
		/* translators: %s: number of items waiting */
		return $counts['waiting'] ? $text . ' ' . sprintf( __( '%s waiting.', 'sitechat-ai' ), number_format_i18n( $counts['waiting'] ) ) : $text;
	}

	private static function page_content() {
		$start = isset( $_GET['index'] ); // phpcs:ignore WordPress.Security.NonceVerification
		echo '<div class="sitechat-card"><p id="sitechat-index-status" role="status">' . esc_html( self::counts_text( Indexer::counts() ) ) . '</p><progress id="sitechat-index-bar" hidden></progress><button type="button" class="button" id="sitechat-reindex" data-continue="' . ( $start ? '1' : '' ) . '">' . esc_html__( 'Read everything again', 'sitechat-ai' ) . '</button><p class="description">' . esc_html__( 'Saved changes are picked up on their own. A full check also runs every night.', 'sitechat-ai' ) . '</p></div>';
		self::open( 'content' );
		echo '<h2>' . esc_html__( 'Content types', 'sitechat-ai' ) . '</h2><p>' . esc_html__( 'Drafts, private, password-protected and hidden items are never read.', 'sitechat-ai' ) . '</p><div class="sitechat-ticks">';
		foreach ( Reader::available_types() as $type => $label ) {
			$count = (int) wp_count_posts( $type )->publish;
			/* translators: %s: number of published items */
			self::tick( 'post_types', $type, $label, in_array( $type, Settings::get( 'post_types' ), true ), sprintf( __( '%s published', 'sitechat-ai' ), number_format_i18n( $count ) ) );
		}
		echo '</div>';
		$fields = ACF::fields();
		if ( $fields ) {
			echo '<h2>' . esc_html__( 'ACF fields', 'sitechat-ai' ) . '</h2><p>' . esc_html__( 'Tick only what visitors may know. Leave out internal notes and cost prices. Nothing here is read until you save this page.', 'sitechat-ai' ) . '</p><p><button type="button" class="button" id="sitechat-all-acf">' . esc_html__( 'Include all', 'sitechat-ai' ) . '</button> <span class="description">' . esc_html__( 'Skips email and user fields. Password fields are never listed.', 'sitechat-ai' ) . '</span></p>';
			$groups = array();
			foreach ( $fields as $key => $field ) {
				$groups[ $field['group'] ][ $key ] = $field;
			}
			foreach ( $groups as $group => $items ) {
				echo '<fieldset class="sitechat-group"><legend>' . esc_html( $group ) . '</legend><div class="sitechat-ticks">';
				foreach ( $items as $key => $field ) {
					self::tick( 'acf_fields', $key, $field['label'], in_array( $key, Settings::get( 'acf_fields' ), true ), $field['options'] ? __( 'site-wide', 'sitechat-ai' ) : str_replace( '_', ' ', $field['type'] ), $field['sensitive'] ? 'is-sensitive' : 'is-acf' );
				}
				echo '</div></fieldset>';
			}
		}
		$keys = Reader::meta_keys();
		if ( $keys ) {
			echo '<h2>' . esc_html__( 'Other custom fields', 'sitechat-ai' ) . '</h2><p>' . esc_html__( 'Fields added by your theme or other plugins. All are off until you tick them.', 'sitechat-ai' ) . '</p><div class="sitechat-ticks">';
			foreach ( $keys as $key ) {
				self::tick( 'meta_fields', $key, $key, in_array( $key, Settings::get( 'meta_fields' ), true ) );
			}
			echo '</div>';
		}
		submit_button( __( 'Save and read content', 'sitechat-ai' ) );
		echo '</form>';
	}

	private static function page_appearance() {
		self::open( 'appearance' );
		echo '<p>' . esc_html__( 'Colour, name and welcome message change in the chat preview in the corner as you type.', 'sitechat-ai' ) . '</p><table class="form-table" role="presentation">';
		self::row( 'name', __( 'Name', 'sitechat-ai' ), self::input( 'name', 'text', 'maxlength="40" required' ), __( 'Shown at the top, always with the label “AI assistant”.', 'sitechat-ai' ) );
		self::row( 'color', __( 'Brand colour', 'sitechat-ai' ), self::input( 'color', 'color' ), __( 'The text colour on it is chosen for you, so it stays readable.', 'sitechat-ai' ) );
		$position = Settings::get( 'position' );
		self::row( 'position', __( 'Corner', 'sitechat-ai' ), '<select id="sc-position" name="sitechat[position]"><option value="right" ' . selected( $position, 'right', false ) . '>' . esc_html__( 'Bottom right', 'sitechat-ai' ) . '</option><option value="left" ' . selected( $position, 'left', false ) . '>' . esc_html__( 'Bottom left', 'sitechat-ai' ) . '</option></select>' );
		self::row( 'welcome', __( 'Welcome message', 'sitechat-ai' ), self::area( 'welcome', 2 ) );
		self::row( 'suggestions', __( 'Suggested questions', 'sitechat-ai' ), self::area( 'suggestions', 4 ), __( 'One on each line, up to four.', 'sitechat-ai' ) );
		self::row( 'contact_url', __( 'Contact link', 'sitechat-ai' ), self::input( 'contact_url', 'text', 'placeholder="' . esc_attr( home_url( '/contact/' ) ) . '"' ), __( 'Offered when the chat can’t answer. A page address, mailto: or tel: link.', 'sitechat-ai' ) );
		self::row( 'contact_label', __( 'Contact link text', 'sitechat-ai' ), self::input( 'contact_label', 'text', 'maxlength="40"' ) );
		echo '</table>';
		submit_button();
		echo '</form>';
	}

	private static function page_behaviour() {
		self::open( 'behaviour' );
		echo '<h2>' . esc_html__( 'Answers', 'sitechat-ai' ) . '</h2><table class="form-table" role="presentation">';
		self::row( 'fallback', __( 'Reply when nothing is found', 'sitechat-ai' ), self::area( 'fallback', 2 ), __( 'Leave blank for a short reply in the visitor’s own language.', 'sitechat-ai' ) );
		self::row( 'instructions', __( 'Style notes', 'sitechat-ai' ), self::area( 'instructions', 3 ), __( 'For example: “Use a warm tone. Call customers guests.” Facts belong on your pages, not here.', 'sitechat-ai' ) );
		self::row( 'strict', __( 'Sensitive business', 'sitechat-ai' ), self::check( 'strict', __( 'Share website information only, and send personal questions to staff', 'sitechat-ai' ) ), __( 'For clinics, law firms and finance businesses.', 'sitechat-ai' ) );
		echo '</table><h2>' . esc_html__( 'Limits', 'sitechat-ai' ) . '</h2><table class="form-table" role="presentation">';
		self::row( 'visitor_limit', __( 'Each visitor, per 10 minutes', 'sitechat-ai' ), self::input( 'visitor_limit', 'number', 'min="1" max="200"' ) . ' ' . esc_html__( 'questions', 'sitechat-ai' ) );
		self::row( 'visitor_daily', __( 'Each visitor, per day', 'sitechat-ai' ), self::input( 'visitor_daily', 'number', 'min="1" max="2000"' ) . ' ' . esc_html__( 'questions', 'sitechat-ai' ) );
		self::row( 'site_daily', __( 'Whole website, per day', 'sitechat-ai' ), self::input( 'site_daily', 'number', 'min="1" max="100000"' ) . ' ' . esc_html__( 'questions', 'sitechat-ai' ) );
		self::row( 'max_length', __( 'Longest question', 'sitechat-ai' ), self::input( 'max_length', 'number', 'min="50" max="1000"' ) . ' ' . esc_html__( 'characters', 'sitechat-ai' ) );
		self::row( 'proxy', __( 'Traffic arrives through', 'sitechat-ai' ), '<select id="sc-proxy" name="sitechat[proxy]"><option value="">' . esc_html__( 'Directly', 'sitechat-ai' ) . '</option><option value="cloudflare" ' . selected( Settings::get( 'proxy' ), 'cloudflare', false ) . '>Cloudflare</option></select>', __( 'Choose Cloudflare only if this site uses it. Otherwise visitors could dodge their limit.', 'sitechat-ai' ) );
		echo '</table><h2>' . esc_html__( 'Privacy', 'sitechat-ai' ) . '</h2><table class="form-table" role="presentation">';
		self::row( 'notice', __( 'Notice before the first message', 'sitechat-ai' ), self::area( 'notice', 2 ) );
		self::row( 'store_chats', __( 'Keep chats', 'sitechat-ai' ), self::check( 'store_chats', __( 'Store questions and replies on this website', 'sitechat-ai' ) ), __( 'Off by default. Helps you see what the chat couldn’t answer.', 'sitechat-ai' ) );
		self::row( 'retention', __( 'Delete chats after', 'sitechat-ai' ), self::input( 'retention', 'number', 'min="1" max="365"' ) . ' ' . esc_html__( 'days', 'sitechat-ai' ) );
		self::row( 'delete_data', __( 'When the plugin is deleted', 'sitechat-ai' ), self::check( 'delete_data', __( 'Also delete its settings, index and chats', 'sitechat-ai' ) ) );
		echo '</table>';
		submit_button();
		echo '</form>';
	}

	private static function page_chats() {
		global $wpdb;
		// phpcs:disable WordPress.DB, WordPress.Security.NonceVerification, PluginCheck.Security.DirectDB
		$table  = DB::table( 'chats' );
		$missed = isset( $_GET['missed'] );
		$page   = max( 1, isset( $_GET['paged'] ) ? absint( $_GET['paged'] ) : 1 );
		$where  = $missed ? 'WHERE answered = 0' : '';
		$total  = (int) $wpdb->get_var( "SELECT COUNT(*) FROM $table $where" );
		$rows   = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM $table $where ORDER BY id DESC LIMIT 25 OFFSET %d", ( $page - 1 ) * 25 ) );
		// phpcs:enable
		if ( ! Settings::get( 'store_chats' ) ) {
			echo '<div class="sitechat-card"><p>' . esc_html__( 'Chats are not being kept.', 'sitechat-ai' ) . ' <a href="' . esc_url( self::url( 'behaviour' ) ) . '">' . esc_html__( 'Turn this on under Behaviour', 'sitechat-ai' ) . '</a></p></div>';
		}
		if ( ! $total && ! $missed ) {
			if ( Settings::get( 'store_chats' ) ) {
				echo '<p>' . esc_html__( 'No chats yet. Your own test messages are not kept.', 'sitechat-ai' ) . '</p>';
			}
			return;
		}
		echo '<ul class="subsubsub"><li><a href="' . esc_url( self::url( 'chats' ) ) . '" class="' . ( $missed ? '' : 'current' ) . '">' . esc_html__( 'All', 'sitechat-ai' ) . '</a> |</li> <li><a href="' . esc_url( self::url( 'chats', array( 'missed' => 1 ) ) ) . '" class="' . ( $missed ? 'current' : '' ) . '">' . esc_html__( 'Not answered', 'sitechat-ai' ) . '</a></li></ul>';
		echo '<table class="widefat striped"><thead><tr><th>' . esc_html__( 'Question', 'sitechat-ai' ) . '</th><th>' . esc_html__( 'Reply', 'sitechat-ai' ) . '</th><th>' . esc_html__( 'Answered', 'sitechat-ai' ) . '</th><th>' . esc_html__( 'Time', 'sitechat-ai' ) . '</th></tr></thead><tbody>';
		foreach ( $rows as $row ) {
			echo '<tr><td>' . esc_html( $row->question ) . '</td><td>' . nl2br( esc_html( $row->answer ) ) . '</td><td>' . esc_html( $row->answered ? __( 'Yes', 'sitechat-ai' ) : __( 'No', 'sitechat-ai' ) ) . '</td><td>' . esc_html( get_date_from_gmt( $row->created_at, get_option( 'date_format' ) . ' ' . get_option( 'time_format' ) ) ) . '</td></tr>';
		}
		if ( ! $rows ) {
			echo '<tr><td colspan="4">' . esc_html__( 'Every question was answered.', 'sitechat-ai' ) . '</td></tr>';
		}
		echo '</tbody></table><div class="tablenav"><div class="tablenav-pages">';
		echo wp_kses_post(
			(string) paginate_links(
				array(
					'base'    => add_query_arg( 'paged', '%#%' ),
					'format'  => '',
					'current' => $page,
					'total'   => max( 1, (int) ceil( $total / 25 ) ),
				)
			)
		);
		echo '</div></div><form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" onsubmit="return confirm(\'' . esc_js( __( 'Delete every stored chat? This can’t be undone.', 'sitechat-ai' ) ) . '\')"><input type="hidden" name="action" value="sitechat_clear_chats">';
		wp_nonce_field( 'sitechat_clear_chats' );
		echo '<button class="button button-link-delete">' . esc_html__( 'Delete all chats', 'sitechat-ai' ) . '</button></form>';
	}

	private static function page_connection() {
		$status = Platform::status( 0 );
		$key    = Settings::license_key();
		echo '<div class="sitechat-card"><p><span class="dashicons ' . ( $status['ok'] ? 'dashicons-yes-alt' : 'dashicons-warning' ) . '" aria-hidden="true"></span> ';
		/* translators: %s: client name on the licence */
		echo esc_html( $status['ok'] ? sprintf( __( 'Connected as %s.', 'sitechat-ai' ), $status['client'] ) : $status['error'] );
		echo '</p></div>';
		self::open( 'connection' );
		echo '<table class="form-table" role="presentation">';
		if ( defined( 'SITECHAT_LICENSE_KEY' ) ) {
			self::row( 'license_key', __( 'Licence key', 'sitechat-ai' ), '<p>' . esc_html__( 'Set in wp-config.php.', 'sitechat-ai' ) . '</p>' );
		} else {
			self::row( 'license_key', __( 'Licence key', 'sitechat-ai' ), '<input type="password" id="sc-license_key" name="sitechat[license_key]" class="regular-text" autocomplete="off" placeholder="' . esc_attr( $key ? 'sc_…' . substr( $key, -4 ) : '' ) . '">', $key ? __( 'Saved. Type a new key to replace it.', 'sitechat-ai' ) : __( 'You get this from your SiteChat provider. It works only on this website.', 'sitechat-ai' ) );
		}
		if ( defined( 'SITECHAT_PLATFORM_URL' ) ) {
			self::row( 'platform_url', __( 'Platform address', 'sitechat-ai' ), '<p><code>' . esc_html( Settings::platform_url() ) . '</code></p>' );
		} else {
			self::row( 'platform_url', __( 'Platform address', 'sitechat-ai' ), self::input( 'platform_url', 'url', 'required' ), __( 'Change this only if your provider asks you to.', 'sitechat-ai' ) );
		}
		echo '</table>';
		submit_button( __( 'Save and connect', 'sitechat-ai' ) );
		echo '</form>';
	}

	/* ---------- Edit screen ---------- */

	public static function meta_box() {
		foreach ( Settings::get( 'post_types' ) as $type ) {
			add_meta_box( 'sitechat', 'SiteChat AI', array( __CLASS__, 'render_meta_box' ), $type, 'side', 'low' );
		}
	}

	public static function render_meta_box( $post ) {
		wp_nonce_field( 'sitechat_meta', 'sitechat_meta' );
		echo '<label><input type="checkbox" name="sitechat_exclude" value="1" ' . checked( (bool) get_post_meta( $post->ID, '_sitechat_exclude', true ), true, false ) . '> ' . esc_html__( 'Keep this out of the chat', 'sitechat-ai' ) . '</label>';
	}

	public static function save_meta_box( $post_id ) {
		if ( ! isset( $_POST['sitechat_meta'] ) || ! wp_verify_nonce( sanitize_key( $_POST['sitechat_meta'] ), 'sitechat_meta' ) || ! current_user_can( 'edit_post', $post_id ) || wp_is_post_revision( $post_id ) ) {
			return;
		}
		if ( empty( $_POST['sitechat_exclude'] ) ) {
			delete_post_meta( $post_id, '_sitechat_exclude' );
		} else {
			update_post_meta( $post_id, '_sitechat_exclude', 1 );
		}
	}

	public static function privacy_text() {
		if ( function_exists( 'wp_add_privacy_policy_content' ) ) {
			wp_add_privacy_policy_content( 'SiteChat AI', '<p>' . esc_html__( 'When you use the chat, your message, the earlier messages in that chat and matching text from this website are sent to our chat provider and to Google Gemini to write a reply. We use a scrambled form of your IP address for up to a day to limit abuse. If we keep chats, we delete them automatically after a set number of days.', 'sitechat-ai' ) . '</p>' );
		}
	}
}
