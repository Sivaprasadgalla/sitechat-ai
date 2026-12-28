<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

/** Loads the chat window on the site. */
final class Widget {

	public static function hooks() {
		add_action(
			'wp_enqueue_scripts',
			static function () {
				if ( Settings::get( 'enabled' ) && '' !== Settings::license_key() && ! is_customize_preview() && ! isset( $_GET['elementor-preview'] ) && apply_filters( 'sitechat_show_widget', true ) ) { // phpcs:ignore WordPress.Security.NonceVerification
					self::enqueue( false );
				}
			}
		);
	}

	public static function enqueue( $test ) {
		wp_enqueue_script(
			'sitechat-widget',
			plugins_url( 'assets/widget.js', SITECHAT_FILE ),
			array(),
			SITECHAT_VERSION,
			array(
				'strategy'  => 'defer',
				'in_footer' => true,
			)
		);
		wp_add_inline_script( 'sitechat-widget', 'window.sitechatConfig=' . wp_json_encode( self::config( $test ), JSON_HEX_TAG | JSON_HEX_AMP ) . ';', 'before' );
	}

	private static function config( $test ) {
		$set     = Settings::all();
		$privacy = get_privacy_policy_url();
		return array(
			'endpoint'     => rest_url( 'sitechat/v1/chat' ),
			'nonce'        => $test ? wp_create_nonce( 'wp_rest' ) : '',
			'css'          => add_query_arg( 'ver', SITECHAT_VERSION, plugins_url( 'assets/widget.css', SITECHAT_FILE ) ),
			'name'         => $set['name'],
			'color'        => $set['color'],
			'textColor'    => self::text_on( $set['color'] ),
			'position'     => $set['position'],
			'welcome'      => $set['welcome'],
			'suggestions'  => array_values( array_filter( explode( "\n", $set['suggestions'] ) ) ),
			'notice'       => $set['notice'],
			'privacyUrl'   => $privacy,
			'contactUrl'   => $set['contact_url'],
			'contactLabel' => $set['contact_label'],
			'maxLength'    => (int) $set['max_length'],
			'text'         => array(
				'label'       => __( 'AI assistant', 'sitechat-ai' ),
				'open'        => __( 'Open chat', 'sitechat-ai' ),
				'close'       => __( 'Close chat', 'sitechat-ai' ),
				'restart'     => __( 'Start a new chat', 'sitechat-ai' ),
				'placeholder' => __( 'Ask a question', 'sitechat-ai' ),
				'send'        => __( 'Send', 'sitechat-ai' ),
				'typing'      => __( 'Looking through the website…', 'sitechat-ai' ),
				'sources'     => __( 'From this website', 'sitechat-ai' ),
				'privacy'     => __( 'Privacy policy', 'sitechat-ai' ),
				'offline'     => __( 'The message didn’t go through. Check your connection and try again.', 'sitechat-ai' ),
				'you'         => __( 'You', 'sitechat-ai' ),
			),
		);
	}

	/** Black or white, whichever is easier to read on the brand colour. */
	public static function text_on( $hex ) {
		$hex = ltrim( $hex, '#' );
		$hex = 3 === strlen( $hex ) ? $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2] : $hex;
		$sum = 0;
		foreach ( array( 0.2126, 0.7152, 0.0722 ) as $i => $share ) {
			$part = hexdec( substr( $hex, $i * 2, 2 ) ) / 255;
			$sum += $share * ( $part <= 0.04045 ? $part / 12.92 : pow( ( $part + 0.055 ) / 1.055, 2.4 ) );
		}
		return $sum > 0.179 ? '#111111' : '#ffffff';
	}
}
