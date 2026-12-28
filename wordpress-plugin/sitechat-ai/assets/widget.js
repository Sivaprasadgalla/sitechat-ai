/* SiteChat AI chat window. No dependencies. Lives in a shadow root, so theme styles can't reach it. */
( function () {
	'use strict';
	const cfg = window.sitechatConfig;
	if ( ! cfg || document.getElementById( 'sitechat-ai' ) ) {
		return;
	}
	const t = cfg.text;
	const KEY = 'sitechat:' + cfg.endpoint;
	const ICONS = {
		chat: 'M21 12a8 8 0 0 1-8 8H4l1.8-3.2A8 8 0 1 1 21 12Z',
		close: 'M6 6l12 12M18 6L6 18',
		restart: 'M4 5v5h5M4.6 14.5A8 8 0 1 0 6 6.6L4 10',
		send: 'M5 12h13M12 5l7 7-7 7',
	};

	const el = ( tag, props, ...children ) => {
		const node = document.createElement( tag );
		for ( const [ key, value ] of Object.entries( props || {} ) ) {
			if ( key in node && key !== 'list' ) {
				node[ key ] = value;
			} else {
				node.setAttribute( key, value );
			}
		}
		node.append( ...children.filter( ( child ) => child !== null ) );
		return node;
	};
	const icon = ( name ) => {
		const svg = document.createElementNS( 'http://www.w3.org/2000/svg', 'svg' );
		const path = document.createElementNS( 'http://www.w3.org/2000/svg', 'path' );
		for ( const [ key, value ] of Object.entries( { viewBox: '0 0 24 24', width: 22, height: 22, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' } ) ) {
			svg.setAttribute( key, value );
		}
		path.setAttribute( 'd', ICONS[ name ] );
		svg.append( path );
		return svg;
	};

	let state = { session: '', open: false, messages: [] };
	try {
		const saved = JSON.parse( sessionStorage.getItem( KEY ) );
		if ( saved && Array.isArray( saved.messages ) ) {
			state = saved;
		}
	} catch ( error ) {} // Storage can be blocked. The chat still works, without memory between pages.
	const newId = () => Array.from( crypto.getRandomValues( new Uint8Array( 12 ) ), ( n ) => n.toString( 16 ).padStart( 2, '0' ) ).join( '' );
	state.session = state.session || newId();
	const save = () => {
		state.messages = state.messages.slice( -30 );
		try {
			sessionStorage.setItem( KEY, JSON.stringify( state ) );
		} catch ( error ) {}
	};

	const host = el( 'div', { id: 'sitechat-ai' } );
	const shadow = host.attachShadow( { mode: 'open' } );
	const title = el( 'h2', { id: 'title' } );
	const log = el( 'div', { className: 'log', role: 'log', 'aria-live': 'polite', tabIndex: 0, 'aria-label': cfg.name } );
	const input = el( 'textarea', { rows: 1, maxLength: cfg.maxLength, placeholder: t.placeholder, 'aria-label': t.placeholder } );
	const send = el( 'button', { className: 'send', type: 'submit', 'aria-label': t.send }, icon( 'send' ) );
	const notice = el( 'p', { className: 'notice' }, cfg.notice + ' ' );
	if ( cfg.privacyUrl ) {
		notice.append( el( 'a', { href: cfg.privacyUrl, target: '_blank', rel: 'noopener' }, t.privacy ) );
	}
	const form = el( 'form', {}, input, send );
	const restart = el( 'button', { type: 'button', title: t.restart, 'aria-label': t.restart }, icon( 'restart' ) );
	const close = el( 'button', { type: 'button', title: t.close, 'aria-label': t.close }, icon( 'close' ) );
	const panel = el( 'section', { className: 'panel', role: 'dialog', 'aria-labelledby': 'title', hidden: true },
		el( 'div', { className: 'head' }, el( 'div', {}, title, el( 'p', {}, t.label ) ), restart, close ), log, notice, form );
	const launch = el( 'button', { className: 'launch', type: 'button', 'aria-label': t.open, 'aria-expanded': 'false' }, icon( 'chat' ) );
	const root = el( 'div', { className: 'root' }, panel, launch );

	/** Builds text nodes only, so a reply can never run code. Knows **bold** and "- " lists. */
	const rich = ( text ) => {
		const out = document.createDocumentFragment();
		const inline = ( node, line ) => line.split( /\*\*(.+?)\*\*/g ).forEach( ( part, i ) => part && node.append( i % 2 ? el( 'strong', {}, part ) : part ) );
		let list = null;
		for ( const line of text.split( '\n' ) ) {
			const item = line.match( /^\s*(?:[-*•]|\d+[.)])\s+(.*)/ );
			if ( item ) {
				if ( ! list ) {
					list = el( 'ul' );
					out.append( list );
				}
				const li = el( 'li' );
				inline( li, item[ 1 ] );
				list.append( li );
			} else if ( line.trim() ) {
				list = null;
				const p = el( 'p' );
				inline( p, line );
				out.append( p );
			}
		}
		return out;
	};
	const safeUrl = ( url ) => {
		try {
			return [ 'http:', 'https:', 'mailto:', 'tel:' ].includes( new URL( url, location.href ).protocol ) ? url : '';
		} catch ( error ) {
			return '';
		}
	};

	const bubble = ( message ) => {
		const mine = message.role === 'user';
		const box = el( 'div', { className: 'msg ' + ( mine ? 'me' : 'bot' ) + ( message.error ? ' error' : '' ) } );
		const inner = el( 'div', { className: 'bubble' } );
		if ( mine ) {
			inner.append( el( 'span', { className: 'sr' }, t.you + ': ' ), el( 'p', {}, message.text ) );
		} else {
			inner.append( rich( message.text ) );
		}
		if ( message.detail ) {
			inner.append( el( 'p', { className: 'detail' }, message.detail ) );
		}
		box.append( inner );
		const sources = ( message.sources || [] ).filter( ( source ) => safeUrl( source.url ) );
		if ( sources.length ) {
			box.append( el( 'div', { className: 'sources' }, el( 'span', {}, t.sources ),
				...sources.map( ( source ) => el( 'a', { href: source.url }, source.title, source.price ? el( 'b', {}, source.price ) : null ) ) ) );
		}
		if ( message.contact && cfg.contactUrl && safeUrl( cfg.contactUrl ) ) {
			box.append( el( 'a', { className: 'contact', href: cfg.contactUrl }, cfg.contactLabel ) );
		}
		return box;
	};

	const render = () => {
		log.replaceChildren( bubble( { role: 'assistant', text: cfg.welcome } ), ...state.messages.map( bubble ) );
		const fresh = ! state.messages.length;
		if ( fresh && cfg.suggestions.length ) {
			log.append( el( 'div', { className: 'ideas' }, ...cfg.suggestions.map( ( idea ) => el( 'button', { type: 'button', onclick: () => ask( idea ) }, idea ) ) ) );
		}
		notice.hidden = ! fresh || ! cfg.notice;
		restart.hidden = fresh;
	};
	const paint = () => {
		title.textContent = cfg.name;
		root.style.setProperty( '--brand', cfg.color );
		root.style.setProperty( '--on-brand', cfg.textColor );
		root.classList.toggle( 'left', cfg.position === 'left' );
	};

	let busy = null;
	const ask = async ( question ) => {
		question = question.trim();
		if ( ! question || busy ) {
			return;
		}
		const history = state.messages.filter( ( m ) => ! m.error ).slice( -6 ).map( ( m ) => ( { role: m.role, text: m.text } ) );
		state.messages.push( { role: 'user', text: question } );
		save();
		render();
		const typing = el( 'div', { className: 'typing' }, el( 'span', { className: 'dots', 'aria-hidden': 'true' }, el( 'i' ), el( 'i' ), el( 'i' ) ), t.typing );
		log.append( typing );
		log.scrollTop = log.scrollHeight;
		input.value = '';
		input.style.height = '';
		send.disabled = true;
		const control = new AbortController();
		busy = control;
		const timer = setTimeout( () => control.abort(), 65000 );
		let message;
		try {
			const headers = { 'Content-Type': 'application/json' };
			if ( cfg.nonce ) {
				headers[ 'X-WP-Nonce' ] = cfg.nonce;
			}
			const response = await fetch( cfg.endpoint, {
				method: 'POST',
				headers,
				credentials: cfg.nonce ? 'same-origin' : 'omit',
				body: JSON.stringify( { question, history, session: state.session } ),
				signal: control.signal,
			} );
			const data = await response.json();
			message = typeof data.reply === 'string'
				? { role: 'assistant', text: data.reply, sources: data.sources, contact: data.contact }
				: { role: 'assistant', error: true, text: data.error || t.offline, detail: data.detail, contact: data.contact };
		} catch ( error ) {
			message = { role: 'assistant', error: true, text: t.offline, contact: true };
		}
		clearTimeout( timer );
		if ( busy !== control ) {
			return; // A new chat was started while waiting.
		}
		busy = null;
		send.disabled = false;
		state.messages.push( message );
		save();
		typing.remove();
		const box = bubble( message );
		log.append( box );
		// Show the start of a long reply, not its end.
		log.scrollTop = box.offsetTop - log.offsetTop - 60;
	};

	const toggle = ( open, focus = true ) => {
		state.open = open;
		save();
		panel.hidden = ! open;
		root.classList.toggle( 'open', open );
		launch.setAttribute( 'aria-expanded', String( open ) );
		launch.setAttribute( 'aria-label', open ? t.close : t.open );
		launch.replaceChildren( icon( open ? 'close' : 'chat' ) );
		if ( open ) {
			log.scrollTop = log.scrollHeight;
		}
		if ( focus ) {
			( open ? input : launch ).focus();
		}
	};

	form.addEventListener( 'submit', ( event ) => {
		event.preventDefault();
		ask( input.value );
	} );
	input.addEventListener( 'keydown', ( event ) => {
		if ( event.key === 'Enter' && ! event.shiftKey && ! event.isComposing ) {
			event.preventDefault();
			ask( input.value );
		}
	} );
	input.addEventListener( 'input', () => {
		input.style.height = 'auto';
		input.style.height = Math.min( 120, input.scrollHeight + 2 ) + 'px';
	} );
	launch.addEventListener( 'click', () => toggle( panel.hidden ) );
	close.addEventListener( 'click', () => toggle( false ) );
	restart.addEventListener( 'click', () => {
		if ( busy ) {
			busy.abort();
			busy = null;
			send.disabled = false;
		}
		state.messages = [];
		state.session = newId();
		save();
		render();
		input.focus();
	} );
	root.addEventListener( 'keydown', ( event ) => {
		event.stopPropagation(); // Keep theme shortcuts from reacting to typing.
		if ( event.key === 'Escape' && ! panel.hidden ) {
			toggle( false );
		}
	} );
	if ( window.visualViewport ) {
		// Keeps the input above the phone keyboard.
		const fit = () => root.style.setProperty( '--view', window.visualViewport.height + 'px' );
		window.visualViewport.addEventListener( 'resize', fit );
		fit();
	}

	paint();
	render();
	const style = el( 'link', { rel: 'stylesheet', href: cfg.css } );
	root.hidden = true;
	root.style.display = 'none';
	style.addEventListener( 'load', () => {
		root.hidden = false;
		root.style.display = '';
		// Stay open between pages on a computer. On a phone it would cover the page just opened.
		if ( state.open && window.matchMedia( '(min-width: 521px)' ).matches ) {
			toggle( true, false );
		}
	} );
	shadow.append( style, root );
	document.body.append( host );

	window.sitechat = {
		open: () => toggle( true ),
		close: () => toggle( false ),
		update: ( values ) => {
			Object.assign( cfg, values );
			if ( values.color ) {
				const [ r, g, b ] = [ 1, 3, 5 ].map( ( i ) => parseInt( values.color.slice( i, i + 2 ), 16 ) / 255 ).map( ( v ) => ( v <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4 ) );
				cfg.textColor = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#111111' : '#ffffff';
			}
			paint();
			render();
		},
	};
} )();
