import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const socket = process.env.LUCIS_TEST_MYSQL_SOCKET;
const user = process.env.LUCIS_TEST_MYSQL_USER ?? 'root';

test('token OAuth riutilizzato solo in memoria e senza cache su disco', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lucis-oauth-test-'));
  try {
    mkdirSync(join(dir, 'vendor'));
    copyFileSync(new URL('../get_access_token.php', import.meta.url), join(dir, 'get_access_token.php'));
    writeFileSync(join(dir, 'credentials.json'), '{}');
    writeFileSync(join(dir, 'vendor', 'autoload.php'), `<?php
      class Google_Service_FirebaseCloudMessaging { const CLOUD_PLATFORM = 'test'; }
      class Google_Client {
        public static int $requests = 0;
        public function setAuthConfig($path) {}
        public function addScope($scope) {}
        public function setAccessToken($token) {}
        public function isAccessTokenExpired() { return false; }
        public function fetchAccessTokenWithAssertion() {
          self::$requests++;
          return ['access_token' => 'oauth-test'];
        }
      }
    `);
    const result = spawnSync('php', [], {
      cwd: dir,
      encoding: 'utf8',
      input: `<?php
        require 'get_access_token.php';
        if (get_access_token('credentials.json') !== 'oauth-test'
            || get_access_token('credentials.json') !== 'oauth-test'
            || Google_Client::$requests !== 1 || file_exists('token.cache')) {
          throw new RuntimeException('Gestione token OAuth non valida');
        }
        try {
          get_access_token('mancante.json');
          throw new LogicException('Credenziali mancanti non rilevate');
        } catch (RuntimeException $error) {}
      `,
    });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('notifiche con schede, eventi e token presenti o mancanti', { skip: !socket }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'lucis-messaggi-test-'));
  try {
    copyFileSync(new URL('../messaggi.inc.php', import.meta.url), join(dir, 'messaggi.inc.php'));
    writeFileSync(join(dir, 'get_access_token.php'), '<?php function get_access_token($path) { return "test"; }');

    const script = `<?php
      function curl_init() { return new stdClass(); }
      function curl_setopt_array($curl, $options) { $curl->options = $options; return true; }
      function curl_setopt($curl, $option, $value) { $curl->options[$option] = $value; return true; }
      function curl_exec($curl) {
        $message = json_decode($curl->options[CURLOPT_POSTFIELDS], true, 512, JSON_THROW_ON_ERROR);
        $GLOBALS['messages'][] = $message;
        $curl->status = $message['message']['token'] === 'reject-token' ? 404 : 200;
        return 'ok';
      }
      function curl_getinfo($curl, $option) { return $curl->status; }
      function curl_errno($curl) { return 0; }
      function curl_close($curl) {}
      require 'messaggi.inc.php';

      $db = new mysqli('localhost', getenv('TEST_MYSQL_USER'), '', 'mysql', 0, getenv('TEST_MYSQL_SOCKET'));
      $db->query('CREATE TEMPORARY TABLE scheda (id_scheda INT PRIMARY KEY, nome_personaggio VARCHAR(100), push_token VARCHAR(100), id_evento INT)');
      $db->query('CREATE TEMPORARY TABLE evento (id_evento INT PRIMARY KEY, nome VARCHAR(100))');
      $db->query("INSERT INTO evento VALUES (1, 'Evento')");
      $db->query("INSERT INTO scheda VALUES (7, 'Ada', 'token-test', 1), (8, 'Senza token', NULL, 1), (9, 'Senza evento', 'token-test', 999), (10, 'Token malformato', 'token non valido', 1), (11, 'Token rifiutato', 'reject-token', 1), (12, 'Token vuoto', '', 1)");

      $messages = [];
      user2master(7, "Ciao 'mondo'", $db);
      master2user(7, 'Risposta', $db);
      if (count($messages) !== 2
          || $messages[0]['message']['notification'] !== ['title' => 'Evento', 'body' => "Ada Ciao 'mondo'"]
          || $messages[1]['message']['notification'] !== ['title' => 'Evento', 'body' => 'Risposta']
          || $messages[0]['message']['token'] !== 'token-test'
          || $messages[1]['message']['token'] !== 'token-test') {
        throw new RuntimeException('Contenuto delle notifiche inatteso');
      }
      foreach (['user2master', 'master2user'] as $send) {
        $send(8, 'Nessun token', $db);
        $send(9, 'Evento assente', $db);
        $send(999, 'Scheda assente', $db);
      }
      if (count($messages) !== 2) throw new RuntimeException('Notifica inviata per dati mancanti');
      if (master2user(8, 'Nessun token', $db, 1) !== true
          || master2user(12, 'Token vuoto', $db, 1) !== true
          || master2user(10, 'Token malformato', $db, 1) !== false
          || master2user(7, 'Evento errato', $db, 2) !== false
          || count($messages) !== 2) {
        throw new RuntimeException('Controllo del token o evento fallito');
      }
      if (master2user(11, 'Rifiutato da FCM', $db, 1) !== false || count($messages) !== 3) {
        throw new RuntimeException('Errore FCM non rilevato');
      }
    `;
    const result = spawnSync('php', [
      '-d', 'disable_functions=curl_init,curl_setopt_array,curl_setopt,curl_exec,curl_getinfo,curl_errno,curl_close',
    ], {
      cwd: dir,
      input: script,
      encoding: 'utf8',
      env: { ...process.env, TEST_MYSQL_SOCKET: socket, TEST_MYSQL_USER: user },
    });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.stderr);
    assert.equal((result.stderr.match(/evento non trovato/g) ?? []).length, 2);
    assert.equal((result.stderr.match(/scheda non trovata/g) ?? []).length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
