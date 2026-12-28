( function () {
	const { __, sprintf } = wp.i18n;
	const byId = ( id ) => document.getElementById( id );

	const button = byId( 'sitechat-reindex' );
	if ( button ) {
		const status = byId( 'sitechat-index-status' );
		const bar = byId( 'sitechat-index-bar' );
		const run = async ( start ) => {
			button.disabled = true;
			bar.hidden = false;
			let total = 0;
			let last = Infinity;
			let stuck = 0;
			try {
				for ( ;; ) {
					const data = await wp.apiFetch( { path: '/sitechat/v1/index', method: 'POST', data: { start } } );
					start = false;
					total = Math.max( total, data.waiting );
					bar.max = total || 1;
					bar.value = total - data.waiting;
					status.textContent = data.waiting
						? sprintf( __( 'Reading your content. %d items left.', 'sitechat-ai' ), data.waiting )
						: sprintf( __( '%1$d items read, in %2$d sections.', 'sitechat-ai' ), data.items, data.sections );
					if ( ! data.waiting ) {
						break;
					}
					// Another process may hold the lock. Wait, then give up politely; it continues in the background.
					stuck = data.waiting < last ? 0 : stuck + 1;
					last = data.waiting;
					if ( stuck > 20 ) {
						status.textContent = __( 'Reading continues in the background.', 'sitechat-ai' );
						break;
					}
					if ( stuck ) {
						await new Promise( ( done ) => setTimeout( done, 1500 ) );
					}
				}
			} catch ( error ) {
				status.textContent = __( 'Reading stopped. It will continue in the background, or you can try again.', 'sitechat-ai' );
			}
			bar.hidden = true;
			button.disabled = false;
		};
		button.addEventListener( 'click', () => run( true ) );
		if ( button.dataset.continue ) {
			run( false );
		}
	}

	const all = byId( 'sitechat-all-acf' );
	if ( all ) {
		all.addEventListener( 'click', () => document.querySelectorAll( '.is-acf' ).forEach( ( box ) => ( box.checked = true ) ) );
	}

	[ 'name', 'color', 'position', 'welcome' ].forEach( ( key ) => {
		const field = byId( 'sc-' + key );
		if ( field ) {
			field.addEventListener( 'input', () => window.sitechat && window.sitechat.update( { [ key ]: field.value } ) );
		}
	} );
} )();
