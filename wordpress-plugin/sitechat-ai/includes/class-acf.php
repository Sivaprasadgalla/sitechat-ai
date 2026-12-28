<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

/** Reads Advanced Custom Fields. Nothing is read until the owner has confirmed the list. */
final class ACF {

	const SENSITIVE = array( 'user', 'email' );
	const NEVER     = array( 'password', 'message', 'tab', 'accordion', 'color_picker', 'oembed', 'icon_picker' );

	public static function active() {
		return function_exists( 'acf_get_field_groups' ) && function_exists( 'get_field_object' );
	}

	/** Every top-level field on content or options pages: key => label, name, type, group, options, sensitive. */
	public static function fields() {
		$out = array();
		if ( ! self::active() ) {
			return $out;
		}
		foreach ( acf_get_field_groups() as $group ) {
			if ( empty( $group['active'] ) ) {
				continue;
			}
			$params = array();
			foreach ( (array) $group['location'] as $rules ) {
				foreach ( (array) $rules as $rule ) {
					$params[] = $rule['param'];
				}
			}
			// Fields on user profiles, comments, menus and widgets are not page content.
			if ( ! array_diff( $params, array( 'user_form', 'user_role', 'current_user', 'current_user_role', 'comment', 'nav_menu', 'nav_menu_item', 'widget', 'taxonomy', 'attachment' ) ) ) {
				continue;
			}
			foreach ( (array) acf_get_fields( $group ) as $field ) {
				if ( in_array( $field['type'], self::NEVER, true ) ) {
					continue;
				}
				$out[ $field['key'] ] = array(
					'label'     => '' !== $field['label'] ? $field['label'] : $field['name'],
					'name'      => $field['name'],
					'type'      => $field['type'],
					'group'     => $group['title'],
					'options'   => in_array( 'options_page', $params, true ),
					'sensitive' => in_array( $field['type'], self::SENSITIVE, true ),
				);
			}
		}
		return $out;
	}

	/** True when ACF manages this custom field, including password fields, which are never offered. */
	public static function owns( $key ) {
		static $names = null;
		if ( null === $names ) {
			$names = array();
			foreach ( self::active() ? acf_get_field_groups() : array() as $group ) {
				$names = array_merge( $names, wp_list_pluck( (array) acf_get_fields( $group ), 'name' ) );
			}
			$names = array_filter( $names, 'strlen' );
		}
		foreach ( $names as $name ) {
			// ACF stores repeater and group rows as "name_0_sub".
			if ( $key === $name || 0 === strpos( $key, $name . '_' ) ) {
				return true;
			}
		}
		return false;
	}

	/** The confirmed fields of one post, or of the options pages, as text. */
	public static function text( $post_id, $options ) {
		if ( ! self::active() || ! Settings::get( 'acf_confirmed' ) ) {
			return '';
		}
		$lines  = array();
		$fields = self::fields();
		foreach ( Settings::get( 'acf_fields' ) as $key ) {
			if ( ! isset( $fields[ $key ] ) || $fields[ $key ]['options'] !== $options ) {
				continue;
			}
			// Posts without the field would otherwise report "No" for true/false fields.
			$saved = $options ? null !== get_option( 'options_' . $fields[ $key ]['name'], null ) : metadata_exists( 'post', $post_id, $fields[ $key ]['name'] );
			$field = $saved ? get_field_object( $key, $options ? 'option' : $post_id, false ) : false;
			if ( $field ) {
				$lines[] = self::format( $field, isset( $field['value'] ) ? $field['value'] : null );
			}
		}
		return implode( "\n", array_filter( $lines, 'strlen' ) );
	}

	/** Formats a raw field value as "Label: value". Nested rows keep their labels together. */
	public static function format( array $field, $value, $nested = false ) {
		$type = $field['type'];
		if ( in_array( $type, self::NEVER, true ) || ( $nested && in_array( $type, self::SENSITIVE, true ) ) ) {
			return '';
		}
		$label = '' !== (string) $field['label'] ? $field['label'] : $field['name'];
		if ( 'true_false' === $type ) {
			return null === $value || '' === $value ? '' : $label . ': ' . ( $value ? __( 'Yes', 'sitechat-ai' ) : __( 'No', 'sitechat-ai' ) );
		}
		if ( null === $value || '' === $value || false === $value || array() === $value ) {
			return '';
		}
		switch ( $type ) {
			case 'group':
			case 'clone':
				$text = self::row( isset( $field['sub_fields'] ) ? $field['sub_fields'] : array(), $value );
				break;
			case 'repeater':
				$rows = array();
				foreach ( (array) $value as $row ) {
					$rows[] = self::row( isset( $field['sub_fields'] ) ? $field['sub_fields'] : array(), $row );
				}
				$rows = array_filter( $rows, 'strlen' );
				return $rows ? $label . ":\n- " . implode( "\n- ", $rows ) : '';
			case 'flexible_content':
				$rows = array();
				foreach ( (array) $value as $row ) {
					foreach ( isset( $field['layouts'] ) ? $field['layouts'] : array() as $layout ) {
						if ( isset( $row['acf_fc_layout'] ) && $layout['name'] === $row['acf_fc_layout'] ) {
							$rows[] = self::row( $layout['sub_fields'], $row );
						}
					}
				}
				$rows = array_filter( $rows, 'strlen' );
				return $rows ? $label . ":\n- " . implode( "\n- ", $rows ) : '';
			case 'relationship':
			case 'post_object':
			case 'page_link':
				$text = implode( ', ', array_filter( array_map( array( __CLASS__, 'linked' ), (array) $value ) ) );
				break;
			case 'taxonomy':
				$names = array();
				foreach ( (array) $value as $term_id ) {
					$term = get_term( (int) $term_id );
					if ( $term instanceof \WP_Term ) {
						$names[] = $term->name;
					}
				}
				$text = implode( ', ', $names );
				break;
			case 'image':
			case 'file':
			case 'gallery':
				$names = array();
				foreach ( (array) $value as $id ) {
					$alt     = (string) get_post_meta( (int) $id, '_wp_attachment_image_alt', true );
					$names[] = implode( ', ', array_unique( array_filter( array( $alt, (string) wp_get_attachment_caption( (int) $id ), get_the_title( (int) $id ) ) ) ) );
				}
				$text = implode( '; ', array_filter( $names ) );
				break;
			case 'user':
				$names = array();
				foreach ( (array) $value as $id ) {
					$user    = get_userdata( (int) $id );
					$names[] = $user ? $user->display_name : '';
				}
				$text = implode( ', ', array_filter( $names ) );
				break;
			case 'google_map':
				$text = is_array( $value ) && isset( $value['address'] ) ? $value['address'] : '';
				break;
			case 'link':
				$text = is_array( $value ) && isset( $value['title'] ) ? $value['title'] : '';
				break;
			case 'select':
			case 'checkbox':
			case 'radio':
			case 'button_group':
				$choices = isset( $field['choices'] ) ? (array) $field['choices'] : array();
				$labels  = array();
				foreach ( (array) $value as $choice ) {
					$labels[] = isset( $choices[ $choice ] ) ? $choices[ $choice ] : $choice;
				}
				$text = implode( ', ', $labels );
				break;
			case 'date_picker':
				$date = \DateTime::createFromFormat( '!Ymd', (string) $value );
				$text = $date ? $date->format( 'j F Y' ) : (string) $value;
				break;
			default:
				$text = is_scalar( $value ) ? (string) $value : '';
				if ( isset( $field['prepend'] ) && '' !== (string) $field['prepend'] ) {
					$text = $field['prepend'] . ' ' . $text;
				}
				if ( isset( $field['append'] ) && '' !== (string) $field['append'] ) {
					$text .= ' ' . $field['append'];
				}
		}
		$text = Reader::plain( (string) $text );
		return '' === $text ? '' : $label . ( false === strpos( $text, "\n" ) ? ': ' : ":\n" ) . $text;
	}

	private static function row( $fields, $row ) {
		$cells = array();
		foreach ( (array) $fields as $field ) {
			$value = null;
			foreach ( array( $field['key'], $field['name'] ) as $key ) {
				if ( is_array( $row ) && array_key_exists( $key, $row ) ) {
					$value = $row[ $key ];
					break;
				}
			}
			$cells[] = self::format( $field, $value, true );
		}
		return implode( '; ', array_filter( $cells, 'strlen' ) );
	}

	/** A linked item is named only when it is itself public. */
	private static function linked( $id ) {
		return is_numeric( $id ) && 'publish' === get_post_status( (int) $id ) && Reader::is_public( (int) $id ) ? get_the_title( (int) $id ) : '';
	}
}
