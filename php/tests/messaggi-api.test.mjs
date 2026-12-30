import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const socket = process.env.LUCIS_TEST_MYSQL_SOCKET;
const user = process.env.LUCIS_TEST_MYSQL_USER ?? 'root';

test('salva e invia le notifiche alle schede selezionate dopo il commit', { skip: !socket }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lucis-messaggi-api-'));
  const database = `lucis_msg_${randomBytes(8).toString('hex')}`;
  let server;
  let created = false;
  function mysql(sql, db) {
    const args = ['--no-defaults', '--protocol=socket', `--socket=${socket}`, '-u', user, '--batch', '--skip-column-names'];
    if (db) args.push(db);
    const result = spawnSync('mysql', args, { input: sql, encoding: 'utf8' });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  try {
    mysql(`CREATE DATABASE \`${database}\``);
    created = true;
    mysql(`
      CREATE TABLE utente (id_utente INT PRIMARY KEY, ruolo VARCHAR(32));
      CREATE TABLE evento (id_evento INT PRIMARY KEY, id_gestore INT);
      CREATE TABLE scheda (id_scheda INT PRIMARY KEY, id_evento INT);
      CREATE TABLE messaggi (id_scheda INT, id_evento INT, nome_personaggio VARCHAR(100), destinatario INT, testo VARCHAR(2048));
      INSERT INTO utente VALUES (1, 'gestore');
      INSERT INTO evento VALUES (1, 1), (2, 2);
      INSERT INTO scheda VALUES (7, 1), (8, 1), (9, 1), (10, 2);
    `, database);
    copyFileSync(new URL('../messaggi.php', import.meta.url), join(dir, 'messaggi.php'));
    writeFileSync(join(dir, 'db2.inc.php'), `<?php
      mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
      $db = new mysqli('localhost', getenv('TEST_MYSQL_USER'), '', getenv('TEST_MYSQL_DB'), 0, getenv('TEST_MYSQL_SOCKET'));
    `);
    writeFileSync(join(dir, 'messaggi.inc.php'), `<?php
      function master2user(int $id, string $text, mysqli $db, int $event): bool {
        $other = new mysqli('localhost', getenv('TEST_MYSQL_USER'), '', getenv('TEST_MYSQL_DB'), 0, getenv('TEST_MYSQL_SOCKET'));
        $statement = $other->prepare('SELECT COUNT(*) AS totale FROM messaggi WHERE testo = ?');
        $statement->bind_param('s', $text);
        $statement->execute();
        $committed = $statement->get_result()->fetch_assoc()['totale'];
        file_put_contents(__DIR__ . '/calls', json_encode([$id, $event, $text, $committed]) . "\\n", FILE_APPEND);
        if ($id === 8) throw new RuntimeException('Errore di prova');
        return $id !== 7;
      }
    `);
    writeFileSync(join(dir, 'router.php'), `<?php
      session_save_path(__DIR__);
      if (parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) === '/session') {
        session_name('lucisgest_session');
        session_start();
        $_SESSION['user_id'] = 1;
        echo 'ok';
        return;
      }
      require __DIR__ . '/messaggi.php';
    `);
    const listener = createServer();
    await new Promise((resolve, reject) => {
      listener.once('error', reject);
      listener.listen(0, '127.0.0.1', resolve);
    });
    const port = listener.address().port;
    await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
    server = spawn('php', ['-S', `127.0.0.1:${port}`, 'router.php'], {
      cwd: dir,
      stdio: 'ignore',
      env: { ...process.env, TEST_MYSQL_SOCKET: socket, TEST_MYSQL_USER: user, TEST_MYSQL_DB: database },
    });
    let session;
    for (let attempt = 0; attempt < 50; attempt++) {
      if (server.exitCode !== null) throw new Error('Server PHP terminato prima dell’avvio');
      try {
        session = await fetch(`http://127.0.0.1:${port}/session`);
        break;
      } catch {
        await delay(50);
      }
    }
    assert.ok(session?.ok, 'Server PHP non disponibile');
    const cookie = session.headers.get('set-cookie').split(';', 1)[0];
    async function send(ids, testo) {
      const response = await fetch(`http://127.0.0.1:${port}/messaggi.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ ids, testo }),
      });
      return { status: response.status, body: await response.json() };
    }
    assert.deepEqual(await send(['7', '8'], 'selezionati'), { status: 201, body: { ok: true, notifiche_fallite: 2 } });
    assert.equal(mysql("SELECT GROUP_CONCAT(destinatario ORDER BY destinatario) FROM messaggi WHERE testo = 'selezionati'", database), '7,8');
    assert.deepEqual(await send(['7', '8', '9'], 'tutti'), { status: 201, body: { ok: true, notifiche_fallite: 2 } });
    assert.equal(mysql("SELECT GROUP_CONCAT(destinatario ORDER BY destinatario) FROM messaggi WHERE testo = 'tutti'", database), '-1');
    assert.equal((await send(['7', '10'], 'altro evento')).status, 409);
    assert.equal(mysql("SELECT COUNT(*) FROM messaggi WHERE testo = 'altro evento'", database), '0');
    const calls = readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
    assert.deepEqual(calls, [
      [7, 1, 'selezionati', 2], [8, 1, 'selezionati', 2],
      [7, 1, 'tutti', 1], [8, 1, 'tutti', 1], [9, 1, 'tutti', 1],
    ]);
  } finally {
    if (server && server.exitCode === null) {
      server.kill('SIGTERM');
      await new Promise((resolve) => server.once('exit', resolve));
    }
    if (created) mysql(`DROP DATABASE \`${database}\``);
    rmSync(dir, { recursive: true, force: true });
  }
});
