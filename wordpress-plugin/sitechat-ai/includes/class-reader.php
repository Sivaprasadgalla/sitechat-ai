<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

/** Turns a post into plain-text sections, split at its headings. */
final class Reader {

	const MAX_CHARS = 1200;
	const SKIP_TAGS = array( 'script', 'style', 'noscript', 'template', 'svg', 'iframe', 'nav', 'footer', 'form', 'button', 'select', 'textarea', 'head' );
	const BLOCKS    = array( 'p', 'div', 'section', 'article', 'ul', 'ol', 'li', 'table', 'tr', 'br', 'blockquote', 'pre', 'dl', 'dt', 'dd', 'figure', 'figcaption', 'header', 'aside', 'main', 'h5', 'h6', 'details', 'summary', 'hr' );

	/** Public post types the owner can choose from: name => label. */
	public static function available_types() {
		$types = array();
		foreach ( get_post_types( array( 'public' => true ), 'objects' ) as $type ) {
			if ( ! in_array( $type->name, array( 'attachment', 'elementor_library', 'e-floating-buttons', 'e-landing-page' ), true ) && is_post_type_viewable( $type ) ) {
				$types[ $type->name ] = $type->labels->name;
			}
		}
		return $types;
	}

	/** Custom field names that are not internal and not managed by ACF. */
	public static function meta_keys() {
		global $wpdb;
		$types = array_keys( self::available_types() );
		$marks = implode( ',', array_fill( 0, count( $types ), '%s' ) );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders, PluginCheck.Security.DirectDB.UnescapedDBParameter
		$keys = $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT m.meta_key FROM {$wpdb->postmeta} m INNER JOIN {$wpdb->posts} p ON p.ID = m.post_id WHERE p.post_type IN ($marks) AND LEFT(m.meta_key, 1) <> '_' ORDER BY m.meta_key LIMIT 300", $types ) );
		return array_values(
			array_filter(
				$keys,
				static function ( $key ) {
					return 'total_sales' !== $key && ! ACF::owns( $key );
				}
			)
		);
	}

	/** Only content that any visitor can open. Checked when indexing and again before every answer. */
	public static function is_public( $post ) {
		$post = get_post( $post );
		if ( ! $post || 'publish' !== $post->post_status || '' !== $post->post_password ) {
			return false;
		}
		if ( ! in_array( $post->post_type, Settings::get( 'post_types' ), true ) || ! is_post_type_viewable( $post->post_type ) ) {
			return false;
		}
		if ( get_post_meta( $post->ID, '_sitechat_exclude', true ) ) {
			return false;
		}
		if ( function_exists( 'wc_get_page_id' ) ) {
			foreach ( array( 'cart', 'checkout', 'myaccount' ) as $page ) {
				if ( (int) wc_get_page_id( $page ) === $post->ID ) {
					return false;
				}
			}
			if ( 'product' === $post->post_type ) {
				$product = wc_get_product( $post->ID );
				if ( ! $product || 'hidden' === $product->get_catalog_visibility() ) {
					return false;
				}
			}
		}
		/** Lets membership plugins keep members-only content out. */
		return (bool) apply_filters( 'sitechat_is_public', true, $post );
	}

	/** Returns a list of array( heading, anchor, content ). */
	public static function sections( \WP_Post $post ) {
		$sections = self::split( self::render( $post ) );
		if ( 'product' === $post->post_type && Woo::active() ) {
			$sections = array_merge( Woo::sections( $post->ID ), $sections );
		} elseif ( '' !== trim( $post->post_excerpt ) ) {
			array_unshift( $sections, self::section( '', '', self::plain( $post->post_excerpt ) ) );
		}
		$facts = array();
		foreach ( Settings::get( 'meta_fields' ) as $key ) {
			if ( ACF::owns( $key ) ) {
				continue; // The field may have been handed to ACF, or made a password, after it was ticked.
			}
			$value = get_post_meta( $post->ID, $key, true );
			if ( is_scalar( $value ) && '' !== trim( (string) $value ) ) {
				$facts[] = ucfirst( trim( str_replace( array( '_', '-' ), ' ', $key ) ) ) . ': ' . self::plain( (string) $value );
			}
		}
		$acf = ACF::text( $post->ID, false );
		if ( '' !== $acf ) {
			$facts[] = $acf;
		}
		foreach ( self::chunks( implode( "\n", $facts ) ) as $chunk ) {
			$sections[] = self::section( __( 'Details', 'sitechat-ai' ), '', $chunk );
		}
		if ( ! $sections ) {
			$sections[] = self::section( '', '', get_the_title( $post ) );
		}
		return $sections;
	}

	public static function section( $heading, $anchor, $content ) {
		return array(
			'heading' => $heading,
			'anchor'  => $anchor,
			'content' => $content,
		);
	}

	/** The finished page output, so builders and shortcodes are read as visitors see them. */
	private static function render( \WP_Post $post ) {
		global $wp_query;
		$old_post        = isset( $GLOBALS['post'] ) ? $GLOBALS['post'] : null;
		$GLOBALS['post'] = $post; // phpcs:ignore WordPress.WP.GlobalVariablesOverride
		setup_postdata( $post );
		$level = ob_get_level();
		ob_start();
		try {
			if ( 'builder' === get_post_meta( $post->ID, '_elementor_edit_mode', true ) && class_exists( '\Elementor\Plugin' ) ) {
				// The "for display" variant returns nothing when the page is the current post, as it is here.
				$html = \Elementor\Plugin::$instance->frontend->get_builder_content( $post->ID );
			} else {
				$html = apply_filters( 'the_content', $post->post_content ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals
			}
		} finally {
			while ( ob_get_level() > $level ) {
				ob_end_clean();
			}
			$GLOBALS['post'] = $old_post; // phpcs:ignore WordPress.WP.GlobalVariablesOverride
			if ( $old_post ) {
				setup_postdata( $old_post );
			} elseif ( $wp_query ) {
				wp_reset_postdata();
			}
		}
		return (string) $html;
	}

	public static function split( $html ) {
		if ( '' === trim( $html ) ) {
			return array();
		}
		if ( ! class_exists( '\DOMDocument' ) ) {
			return self::pack( array( self::section( '', '', self::plain( $html ) ) ) );
		}
		$dom    = new \DOMDocument();
		$before = libxml_use_internal_errors( true );
		$dom->loadHTML( '<?xml encoding="utf-8"?><html><body>' . $html . '</body></html>', LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING );
		libxml_clear_errors();
		libxml_use_internal_errors( $before );
		$parts = array( self::section( '', '', '' ) );
		$body  = $dom->getElementsByTagName( 'body' )->item( 0 );
		if ( $body ) {
			self::walk( $body, $parts );
		}
		return self::pack( $parts );
	}

	private static function walk( \DOMNode $node, array &$parts ) {
		foreach ( $node->childNodes as $child ) {
			$last = count( $parts ) - 1;
			if ( XML_TEXT_NODE === $child->nodeType ) {
				$parts[ $last ]['content'] .= preg_replace( '/\s+/u', ' ', $child->nodeValue );
				continue;
			}
			if ( ! $child instanceof \DOMElement ) {
				continue;
			}
			$tag = strtolower( $child->tagName );
			if ( in_array( $tag, self::SKIP_TAGS, true ) || preg_match( '/cookie|breadcrumb|screen-reader-text/i', $child->getAttribute( 'class' ) ) ) {
				continue;
			}
			if ( preg_match( '/^h[1-4]$/', $tag ) ) {
				$heading = trim( preg_replace( '/\s+/u', ' ', $child->textContent ) );
				if ( '' !== $heading ) {
					$parts[] = self::section( $heading, $child->getAttribute( 'id' ), '' );
				}
				continue;
			}
			if ( 'img' === $tag ) {
				$parts[ $last ]['content'] .= ' ' . $child->getAttribute( 'alt' ) . ' ';
				continue;
			}
			$block = in_array( $tag, self::BLOCKS, true );
			if ( $block ) {
				$parts[ $last ]['content'] .= 'li' === $tag ? "\n- " : "\n";
			}
			self::walk( $child, $parts );
			$last = count( $parts ) - 1;
			if ( 'td' === $tag || 'th' === $tag ) {
				$parts[ $last ]['content'] .= ' | ';
			} elseif ( $block ) {
				$parts[ $last ]['content'] .= "\n";
			}
		}
	}

	private static function pack( array $parts ) {
		$out = array();
		foreach ( $parts as $part ) {
			$text = self::tidy( $part['content'] );
			if ( '' === $text && '' === $part['heading'] ) {
				continue;
			}
			foreach ( '' === $text ? array( $part['heading'] ) : self::chunks( $text ) as $chunk ) {
				$out[] = self::section( $part['heading'], $part['anchor'], $chunk );
			}
		}
		return $out;
	}

	private static function tidy( $text ) {
		$text = str_replace( "\xc2\xa0", ' ', $text );
		$text = preg_replace( array( '/[ \t]+/u', '/ ?\n ?/u', '/(\n-)+(?=\n|$)/u', '/\n{2,}/u' ), array( ' ', "\n", '', "\n" ), $text );
		return trim( $text );
	}

	public static function plain( $html ) {
		$html = preg_replace( '#<(script|style)\b[^>]*>.*?</\1>#is', ' ', $html );
		$html = preg_replace( '#<(br|/p|/div|/li|/h[1-6]|/tr)\b[^>]*>#i', "\n", $html );
		return self::tidy( html_entity_decode( wp_strip_all_tags( $html ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
	}

	/** Splits long text at line ends, then sentence ends, then spaces. */
	public static function chunks( $text ) {
		$text = trim( $text );
		$out  = array();
		while ( mb_strlen( $text ) > self::MAX_CHARS ) {
			$part = mb_substr( $text, 0, self::MAX_CHARS );
			$cut  = 0;
			foreach ( array( "\n", '. ', '। ', ' ' ) as $mark ) {
				$at = mb_strrpos( $part, $mark );
				if ( false !== $at && $at > self::MAX_CHARS * 0.5 ) {
					$cut = $at + mb_strlen( $mark );
					break;
				}
			}
			$cut   = $cut ? $cut : self::MAX_CHARS;
			$out[] = trim( mb_substr( $text, 0, $cut ) );
			$text  = trim( mb_substr( $text, $cut ) );
		}
		if ( '' !== $text ) {
			$out[] = $text;
		}
		return $out;
	}
}
