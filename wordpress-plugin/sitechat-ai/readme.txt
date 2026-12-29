=== SiteChat AI ===
Contributors: sitechatai
Tags: chatbot, ai, woocommerce, support, search
Requires at least: 6.5
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.1.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Answers visitors' questions from your own pages, products and custom fields, with links to the source.

== Description ==

SiteChat AI reads the content you choose and answers questions from it. When the site doesn't hold the answer, the chat says so and offers your contact link.

* Pages, posts, products, custom post types and ACF fields
* Works with Elementor and other builders, by reading the finished page
* WooCommerce price and stock looked up live for every answer
* Limits for each visitor and for the whole site
* Chats are not kept unless you turn that on

You need a licence key from your SiteChat provider.

== External services ==

This plugin sends data to the SiteChat platform set on the Connection page, which passes it to Google Gemini to write replies.

* On connecting: site address, site name, WordPress version and plugin version.
* For each question: the visitor's message, up to six earlier messages of that chat, the site name, and matching sections of your public content.

Visitor IP addresses are not sent. Google's terms: https://ai.google.dev/gemini-api/terms

== Installation ==

1. Upload the ZIP under Plugins > Add New > Upload Plugin and activate it.
2. Open SiteChat AI > Connection and paste your licence key.
3. Open SiteChat AI > Content, choose what the chat may read, and save.
4. Test the chat on the Overview page, then turn it on.

== Changelog ==

= 1.1.0 =
* Answers questions about the whole shop, such as what is on sale, what is sold out, the cheapest products or gifts under a price.
* Finds more of what a visitor asks about, including two topics in one question.
* Handles long pages in Hindi and similar scripts.

= 1.0.0 =
* First release.
