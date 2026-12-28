<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

/** WooCommerce products. Price and stock are never stored in the index. */
final class Woo {

	public static function active() {
		return function_exists( 'wc_get_product' );
	}

	public static function sections( $post_id ) {
		$product = wc_get_product( $post_id );
		if ( ! $product ) {
			return array();
		}
		$lines = array( __( 'Product', 'sitechat-ai' ) . ': ' . $product->get_name() );
		$terms = array(
			'product_cat' => __( 'Categories', 'sitechat-ai' ),
			'product_tag' => __( 'Tags', 'sitechat-ai' ),
		);
		foreach ( $terms as $taxonomy => $label ) {
			$names = wp_get_post_terms(
				$post_id,
				$taxonomy,
				array(
					'fields'  => 'names',
					'exclude' => array( (int) get_option( 'default_product_cat' ) ), // "Uncategorized" says nothing.
				)
			);
			if ( ! is_wp_error( $names ) && $names ) {
				$lines[] = $label . ': ' . implode( ', ', $names );
			}
		}
		if ( $product->get_sku() ) {
			$lines[] = 'SKU: ' . $product->get_sku();
		}
		foreach ( $product->get_attributes() as $attribute ) {
			if ( $attribute instanceof \WC_Product_Attribute && ( $attribute->get_visible() || $attribute->get_variation() ) ) {
				$values  = $attribute->is_taxonomy() ? wc_get_product_terms( $post_id, $attribute->get_name(), array( 'fields' => 'names' ) ) : $attribute->get_options();
				$lines[] = wc_attribute_label( $attribute->get_name(), $product ) . ': ' . implode( ', ', $values );
			}
		}
		$short = Reader::plain( $product->get_short_description() );
		if ( '' !== $short ) {
			$lines[] = $short;
		}
		$out = array();
		foreach ( Reader::chunks( implode( "\n", $lines ) ) as $chunk ) {
			$out[] = Reader::section( '', '', $chunk );
		}
		return $out;
	}

	/** Current price and stock, read from the shop at answer time. */
	public static function live( $post_id ) {
		$product = wc_get_product( $post_id );
		if ( ! $product ) {
			return '';
		}
		if ( ! $product->is_type( 'variable' ) ) {
			return self::price_and_stock( $product );
		}
		$lines = array( __( 'Price range', 'sitechat-ai' ) . ': ' . self::price( $product ) );
		foreach ( array_slice( $product->get_visible_children(), 0, 30 ) as $id ) {
			$variation = wc_get_product( $id );
			if ( $variation && $variation->variation_is_visible() ) {
				$lines[] = '- ' . wp_strip_all_tags( wc_get_formatted_variation( $variation, true, true ) ) . '. ' . self::price_and_stock( $variation );
			}
		}
		return implode( "\n", $lines );
	}

	public static function price( \WC_Product $product ) {
		if ( $product->is_type( array( 'variable', 'grouped' ) ) ) {
			$html = preg_replace( '#<span class="screen-reader-text">.*?</span>#s', '', $product->get_price_html() );
			return Reader::plain( $html );
		}
		return '' === $product->get_price() ? '' : Reader::plain( wc_price( wc_get_price_to_display( $product ) ) );
	}

	private static function price_and_stock( \WC_Product $product ) {
		$price = self::price( $product );
		$text  = '' === $price ? __( 'No price is shown online.', 'sitechat-ai' ) : __( 'Price', 'sitechat-ai' ) . ': ' . $price;
		if ( '' !== $price && $product->is_on_sale() && '' !== $product->get_regular_price() ) {
			$regular = wc_get_price_to_display( $product, array( 'price' => $product->get_regular_price() ) );
			/* translators: %s: regular price */
			$text .= ' (' . sprintf( __( 'on sale, regular price %s', 'sitechat-ai' ), Reader::plain( wc_price( $regular ) ) ) . ')';
		}
		$stock = $product->get_availability();
		$stock = isset( $stock['availability'] ) ? wp_strip_all_tags( $stock['availability'] ) : '';
		if ( '' === $stock ) {
			$stock = $product->is_in_stock() ? __( 'In stock', 'sitechat-ai' ) : __( 'Out of stock', 'sitechat-ai' );
		}
		return $text . '. ' . __( 'Stock', 'sitechat-ai' ) . ': ' . $stock . '.';
	}
}
