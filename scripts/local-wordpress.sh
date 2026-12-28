#!/usr/bin/env bash
# Local WordPress test site at http://localhost:8088. Usage: scripts/local-wordpress.sh start|stop|test
# PHP and MariaDB live in .local-wp/ and are not installed on the system. The login is in .local-wp/login.env.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
site="$root/.local-wp"
[[ -d "$site/wordpress" ]] || { echo "No local site found in .local-wp/"; exit 1; }
export LD_LIBRARY_PATH="$site/stack/usr/lib/x86_64-linux-gnu" PHPRC="$site/php.ini" PHP_INI_SCAN_DIR=
php="$site/stack/usr/bin/php8.5"
mkdir -p "$site/run"
running() { [[ -f "$site/run/$1.pid" ]] && kill -0 "$(cat "$site/run/$1.pid")" 2>/dev/null; }
case "${1:-}" in
	start)
		if ! running db; then
			nohup "$site/stack/usr/sbin/mariadbd" --no-defaults --basedir="$site/stack/usr" --datadir="$site/db" --socket="$site/run/db.sock" \
				--pid-file="$site/run/db.pid" --port=33070 --bind-address=127.0.0.1 --lc-messages-dir="$site/stack/usr/share/mysql" >"$site/run/db.log" 2>&1 &
			for _ in $(seq 1 40); do [[ -S "$site/run/db.sock" ]] && break; sleep 0.5; done
		fi
		if ! running web; then
			PHP_CLI_SERVER_WORKERS=6 nohup "$php" -S localhost:8088 -t "$site/wordpress" "$site/router.php" >"$site/run/web.log" 2>&1 &
			echo $! >"$site/run/web.pid"
		fi
		echo "WordPress: http://localhost:8088   Admin: http://localhost:8088/wp-admin/   Login: .local-wp/login.env"
		;;
	stop)
		for name in web db; do running "$name" && kill "$(cat "$site/run/$name.pid")"; rm -f "$site/run/web.pid"; done
		echo "Stopped"
		;;
	test) "$php" "$site/wp-cli.phar" --path="$site/wordpress" eval-file "$root/wordpress-plugin/tests/integration.php" ;;
	*) echo "Usage: scripts/local-wordpress.sh start|stop|test"; exit 1 ;;
esac
