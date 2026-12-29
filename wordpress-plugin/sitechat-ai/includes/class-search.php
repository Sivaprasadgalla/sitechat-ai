<?php
namespace SiteChat;

defined( 'ABSPATH' ) || exit;

// phpcs:disable WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL, WordPress.DB.PreparedSQLPlaceholders, PluginCheck.Security.DirectDB.UnescapedDBParameter -- own tables, every value goes through prepare().

/** Finds the best sections for a set of search words. */
final class Search {

	const LIMIT    = 7;
	const PER_POST = 3;
	const PRODUCTS = 5;

	/**
	 * The visitor's own words count too, because the platform's words can miss the one that matters,
	 * such as "outside India". With $only, looks in those posts and returns one section for each.
	 */
	public static function find( array $terms, $question = '', array $only = array() ) {
		global $wpdb;
		$ranks = self::expand( $terms );
		$own   = count( $ranks );
		$ranks += self::own_words( $question );
		if ( ! $ranks ) {
			return array();
		}
		$terms = array_map( 'strval', array_keys( $ranks ) );
		$ranks = array_values( $ranks );
		$table = DB::table( 'sections' );
		$likes = array();
		foreach ( $terms as $term ) {
			$likes[] = '%' . $wpdb->esc_like( $term ) . '%';
		}

		// Words found in few sections say more about the question than words found everywhere.
		$count = array( 'COUNT(*)' );
		$args  = array();
		foreach ( $likes as $like ) {
			$count[] = 'SUM(CASE WHEN content LIKE %s OR title LIKE %s OR heading LIKE %s THEN 1 ELSE 0 END)';
			array_push( $args, $like, $like, $like );
		}
		$found = $wpdb->get_row( $wpdb->prepare( 'SELECT ' . implode( ', ', $count ) . " FROM $table", $args ), ARRAY_N );
		$total = $found ? (int) $found[0] : 0;
		if ( ! $total ) {
			return array();
		}
		$score  = array();
		$where  = array();
		$args   = array();
		$wargs  = array();
		$weight = array();
		foreach ( $likes as $i => $like ) {
			$hits = (int) $found[ $i + 1 ];
			if ( ! $hits ) {
				continue;
			}
			// A visitor's word found everywhere, such as "the", ends up near zero in any language.
			$weight[ $i ] = log( ( $i < $own ? 1 : 0 ) + $total / $hits ) * $ranks[ $i ];
			$score[]      = '(CASE WHEN title LIKE %s THEN 3 ELSE 0 END + CASE WHEN heading LIKE %s THEN 2 ELSE 0 END + CASE WHEN content LIKE %s THEN 1 ELSE 0 END) * %f';
			array_push( $args, $like, $like, $like, $weight[ $i ] );
			$where[] = '(title LIKE %s OR heading LIKE %s OR content LIKE %s)';
			array_push( $wargs, $like, $like, $like );
		}
		// The visitor's words only help to rank. When the platform's words find nothing, neither does the search.
		if ( ! $weight || min( array_keys( $weight ) ) >= $own ) {
			return array();
		}
		$in   = $only ? ' AND post_id IN (' . implode( ',', array_map( 'intval', $only ) ) . ')' : '';
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT id, post_id, title, heading, anchor, content, ' . implode( ' + ', $score ) . " AS score FROM $table WHERE (" . implode( ' OR ', $where ) . ")$in ORDER BY score DESC, id ASC LIMIT 60", array_merge( $args, $wargs ) ) );

		// Rank again by whole words, so "art" does not match "cart".
		foreach ( $rows as $row ) {
			$row->score = 0;
			$row->words = array();
			foreach ( $weight as $i => $value ) {
				$word       = '/(?<![\p{L}\p{N}])' . preg_quote( $terms[ $i ], '/' ) . '/iu';
				$points      = 3 * preg_match( $word, $row->title ) + 2 * preg_match( $word, $row->heading ) + min( 3, (int) preg_match_all( $word, $row->content ) );
				$row->score += $value * $points;
				if ( $points && $value >= 1 ) {
					$row->words[] = $i; // Words that say something, not ones found on most pages.
				}
			}
		}
		usort(
			$rows,
			static function ( $a, $b ) {
				return $b->score <=> $a->score;
			}
		);
		$out   = array();
		$posts = array();
		$most  = $only ? 1 : self::PER_POST;
		foreach ( $rows as $row ) {
			$id = (int) $row->post_id;
			if ( $row->score <= 0 || $row->score < $rows[0]->score * 0.12 ) {
				break;
			}
			if ( ( isset( $posts[ $id ] ) ? $posts[ $id ] : 0 ) >= $most || ( $id && ! Reader::is_public( $id ) ) ) {
				continue;
			}
			$posts[ $id ] = ( isset( $posts[ $id ] ) ? $posts[ $id ] : 0 ) + 1;
			$out[]        = $row;
			if ( count( $out ) >= self::LIMIT ) {
				break;
			}
		}

		// One topic can fill every place. For "3 mugs delivered to Mumbai", add the best section about Mumbai too.
		$seen = $out ? array_merge( ...wp_list_pluck( $out, 'words' ) ) : array();
		foreach ( $only || count( $out ) < self::LIMIT ? array() : $rows as $row ) {
			if ( count( $out ) >= self::LIMIT + 3 ) {
				break;
			}
			if ( array_diff( $row->words, $seen ) && ( ! $row->post_id || Reader::is_public( (int) $row->post_id ) ) ) {
				$out[] = $row;
				$seen  = array_merge( $seen, $row->words );
			}
		}
		return $out;
	}

	/**
	 * Adds the single words of each phrase, so "blue mug" also finds "Blue Stoneware Mug".
	 * Returns term => importance. Earlier terms matter more, and split words a little less.
	 */
	private static function expand( array $terms ) {
		$ranks = array();
		$words = array();
		foreach ( array_slice( array_values( array_filter( array_map( 'trim', $terms ), 'strlen' ) ), 0, 8 ) as $i => $term ) {
			$rank  = 1 - $i * 0.06;
			$term  = mb_strtolower( $term );
			$parts = preg_split( '/[^\p{L}\p{M}\p{N}]+/u', $term, -1, PREG_SPLIT_NO_EMPTY );
			if ( ! isset( $ranks[ $term ] ) ) {
				$ranks[ $term ] = $rank;
			}
			foreach ( count( $parts ) > 1 ? $parts : array() as $part ) {
				if ( mb_strlen( $part ) > 2 && ! isset( $words[ $part ] ) ) {
					$words[ $part ] = $rank * 0.6;
				}
			}
		}
		return array_slice( $ranks + $words, 0, 16, true );
	}

	/** Up to 12 words from the question itself, each worth half as much as the platform's first word. */
	private static function own_words( $question ) {
		$words = array();
		foreach ( preg_split( '/[^\p{L}\p{M}\p{N}]+/u', mb_strtolower( $question ), -1, PREG_SPLIT_NO_EMPTY ) as $word ) {
			if ( mb_strlen( $word ) > 2 ) {
				$words[ $word ] = 0.5;
			}
		}
		return array_slice( $words, 0, 12, true );
	}

	/** The live product list as a section of its own, then the products that fit the question best. */
	public static function shop( array $terms, $question, array $list ) {
		global $wpdb;
		$page = (int) wc_get_page_id( 'shop' );
		$page = $page > 0 && 'publish' === get_post_status( $page ) ? $page : 0;
		$rows = array(
			(object) array(
				'id'      => 'shop',
				'post_id' => $page,
				'title'   => $page ? get_the_title( $page ) : __( 'Shop', 'sitechat-ai' ),
				'heading' => '',
				'anchor'  => '',
				'content' => $list['text'],
			),
		);
		if ( ! $list['ids'] ) {
			return $rows;
		}
		// The first product leads: it is the cheapest one when the visitor asks for that.
		$ids = array( $list['ids'][0] );
		foreach ( self::find( $terms, $question, $list['ids'] ) as $row ) {
			$ids[] = (int) $row->post_id;
		}
		foreach ( array_slice( array_unique( array_merge( $ids, $list['ids'] ) ), 0, self::PRODUCTS ) as $id ) {
			$rows[] = $wpdb->get_row( $wpdb->prepare( 'SELECT id, post_id, title, heading, anchor, content FROM ' . DB::table( 'sections' ) . ' WHERE post_id = %d ORDER BY id LIMIT 1', $id ) );
		}
		return array_filter( $rows );
	}

	/** Home and about pages, for questions about the business as a whole. */
	public static function about() {
		global $wpdb;
		$ids   = array( (int) get_option( 'page_on_front' ) );
		$about = get_posts(
			array(
				'post_type'   => 'page',
				'post_status' => 'publish',
				'name'        => 'about',
				'numberposts' => 1,
				'fields'      => 'ids',
			)
		);
		$about = $about ? $about : get_posts(
			array(
				'post_type'   => 'page',
				'post_status' => 'publish',
				'name'        => 'about-us',
				'numberposts' => 1,
				'fields'      => 'ids',
			)
		);
		$out = array();
		foreach ( array_unique( array_filter( array_merge( $ids, $about ) ) ) as $id ) {
			if ( Reader::is_public( $id ) ) {
				$out = array_merge( $out, $wpdb->get_results( $wpdb->prepare( 'SELECT id, post_id, title, heading, anchor, content FROM ' . DB::table( 'sections' ) . ' WHERE post_id = %d ORDER BY id LIMIT 3', $id ) ) );
			}
		}
		return $out;
	}
}
