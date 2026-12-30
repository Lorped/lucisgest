<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data, JSON_THROW_ON_ERROR);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['GET', 'POST'], true)) {
    respond(405, ['error' => 'Metodo non consentito']);
}
if ($method === 'POST' && !preg_match('/^application\/json(?:\s*;|$)/i', $_SERVER['CONTENT_TYPE'] ?? '')) {
    respond(415, ['error' => 'Formato non supportato']);
}

session_name('lucisgest_session');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    'httponly' => true,
    'samesite' => 'Strict',
]);
ini_set('session.use_strict_mode', '1');
session_start();
if (!isset($_SESSION['user_id']) || !is_int($_SESSION['user_id'])) {
    respond(401, ['error' => 'Autenticazione richiesta']);
}

$inTransaction = false;
try {
    require __DIR__ . '/db2.inc.php';
    $statement = $db->prepare('SELECT ruolo FROM utente WHERE id_utente = ?');
    $statement->bind_param('i', $_SESSION['user_id']);
    $statement->execute();
    $user = $statement->get_result()->fetch_assoc();
    if (!$user) {
        respond(401, ['error' => 'Autenticazione richiesta']);
    }
    if ($user['ruolo'] !== 'amministratore') {
        respond(403, ['error' => 'Operazione riservata agli amministratori']);
    }

    if ($method === 'GET') {
        $events = $db->query("SELECT e.id_evento AS id, e.nome, e.status, u.userid AS gestore
            FROM evento e JOIN utente u ON u.id_utente = e.id_gestore ORDER BY e.id_evento DESC")
            ->fetch_all(MYSQLI_ASSOC);
        $db->query('SET SESSION information_schema_stats_expiry = 0');
        $next = $db->query("SELECT AUTO_INCREMENT AS prossimo FROM information_schema.TABLES
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'evento'")->fetch_assoc();
        if (!$next || $next['prossimo'] === null) {
            throw new RuntimeException('Numero evento non disponibile');
        }
        respond(200, ['eventi' => $events, 'prossimo' => (int) $next['prossimo']]);
    }

    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input) || !isset($input['action']) || !is_string($input['action'])) {
        respond(400, ['error' => 'Dati non validi']);
    }

    if ($input['action'] === 'create') {
        if (!isset($input['nome'], $input['gestore'], $input['password'])
            || !is_string($input['nome']) || !is_string($input['gestore']) || !is_string($input['password'])) {
            respond(400, ['error' => 'Dati non validi']);
        }
        $nome = trim($input['nome']);
        $gestore = trim($input['gestore']);
        if (!preg_match('/^.{1,150}$/usD', $nome)
            || ($gestore !== '' && !preg_match('/^.{1,100}$/usD', $gestore))) {
            respond(400, ['error' => 'Nome evento o gestore non valido']);
        }
    } elseif (in_array($input['action'], ['password', 'status', 'delete'], true)) {
        if (!isset($input['id']) || !is_int($input['id']) || $input['id'] < 1 || $input['id'] > 2147483647) {
            respond(400, ['error' => 'Evento non valido']);
        }
    } else {
        respond(400, ['error' => 'Operazione non valida']);
    }

    if (in_array($input['action'], ['create', 'password'], true)) {
        if (!isset($input['password']) || !is_string($input['password'])
            || $input['password'] === '' || strlen($input['password']) > 72
            || str_contains($input['password'], "\0")) {
            respond(400, ['error' => 'La password deve contenere da 1 a 72 byte']);
        }
        $hash = password_hash($input['password'], PASSWORD_DEFAULT);
    }

    if ($input['action'] === 'create') {
        $db->begin_transaction();
        $inTransaction = true;
        $temporary = '__lucis_pending_' . bin2hex(random_bytes(16));
        $statement = $db->prepare("INSERT INTO utente (userid, password_hash, ruolo) VALUES (?, ?, 'gestore')");
        $statement->bind_param('ss', $temporary, $hash);
        $statement->execute();
        $managerId = $db->insert_id;
        $statement = $db->prepare("INSERT INTO evento (nome, id_gestore, status) VALUES (?, ?, 'attivo')");
        $statement->bind_param('si', $nome, $managerId);
        $statement->execute();
        $eventId = $db->insert_id;
        if ($gestore === '') $gestore = 'gestore' . $eventId;
        $statement = $db->prepare('UPDATE utente SET userid = ? WHERE id_utente = ?');
        $statement->bind_param('si', $gestore, $managerId);
        $statement->execute();
        $db->commit();
        $inTransaction = false;
        respond(201, ['id' => $eventId, 'gestore' => $gestore]);
    }

    if ($input['action'] === 'delete') {
        $db->begin_transaction();
        $inTransaction = true;
        $statement = $db->prepare('SELECT id_gestore, status FROM evento WHERE id_evento = ? FOR UPDATE');
        $statement->bind_param('i', $input['id']);
        $statement->execute();
        $event = $statement->get_result()->fetch_assoc();
        if (!$event) {
            $db->rollback();
            $inTransaction = false;
            respond(404, ['error' => 'Evento non trovato']);
        }
        if ($event['status'] !== 'onhold') {
            $db->rollback();
            $inTransaction = false;
            respond(409, ['error' => "Metti l'evento in on-hold prima di eliminarlo"]);
        }

        $managerId = (int) $event['id_gestore'];
        $statement = $db->prepare("SELECT id_utente FROM utente WHERE id_utente = ? AND ruolo = 'gestore' FOR UPDATE");
        $statement->bind_param('i', $managerId);
        $statement->execute();
        if (!$statement->get_result()->fetch_assoc()) {
            $db->rollback();
            $inTransaction = false;
            respond(409, ['error' => 'Gestore associato non valido']);
        }

        $statement = $db->prepare('DELETE FROM valore_scheda WHERE id_evento = ?');
        $statement->bind_param('i', $input['id']);
        $statement->execute();

        $statement = $db->prepare('DELETE oo FROM opzione_oggetto oo
            LEFT JOIN oggetto o ON o.id_oggetto = oo.id_oggetto
            LEFT JOIN campo_evento c ON c.id_campo = oo.id_campo
            WHERE o.id_evento = ? OR c.id_evento = ?');
        $statement->bind_param('ii', $input['id'], $input['id']);
        $statement->execute();

        $statement = $db->prepare('DELETE oc FROM opzione_campo oc
            JOIN campo_evento c ON c.id_campo = oc.id_campo WHERE c.id_evento = ?');
        $statement->bind_param('i', $input['id']);
        $statement->execute();

        $statement = $db->prepare('DELETE gom FROM gruppi_oggetti_membri gom
            LEFT JOIN gruppi_oggetti g ON g.id_gruppo = gom.id_gruppo
            LEFT JOIN oggetto o ON o.id_oggetto = gom.id_oggetto
            WHERE g.id_evento = ? OR o.id_evento = ?');
        $statement->bind_param('ii', $input['id'], $input['id']);
        $statement->execute();

        $statement = $db->prepare('DELETE cg FROM completamento_gruppo cg
            JOIN gruppi_oggetti g ON g.id_gruppo = cg.id_gruppo WHERE g.id_evento = ?');
        $statement->bind_param('i', $input['id']);
        $statement->execute();

        $statement = $db->prepare('DELETE FROM gruppi_oggetti WHERE id_evento = ?');
        $statement->bind_param('i', $input['id']);
        $statement->execute();

        $statement = $db->prepare('DELETE FROM oggetto WHERE id_evento = ?');
        $statement->bind_param('i', $input['id']);
        $statement->execute();

        $statement = $db->prepare('DELETE FROM campo_evento WHERE id_evento = ?');
        $statement->bind_param('i', $input['id']);
        $statement->execute();

        $statement = $db->prepare('DELETE FROM messaggi WHERE id_evento = ?');
        $statement->bind_param('i', $input['id']);
        $statement->execute();

        $statement = $db->prepare('DELETE FROM scheda WHERE id_evento = ?');
        $statement->bind_param('i', $input['id']);
        $statement->execute();

        $statement = $db->prepare('DELETE FROM evento WHERE id_evento = ?');
        $statement->bind_param('i', $input['id']);
        $statement->execute();
        if ($statement->affected_rows !== 1) {
            $db->rollback();
            $inTransaction = false;
            respond(404, ['error' => 'Evento non trovato']);
        }

        $statement = $db->prepare('SELECT id_evento FROM evento WHERE id_gestore = ? LIMIT 1');
        $statement->bind_param('i', $managerId);
        $statement->execute();
        if (!$statement->get_result()->fetch_assoc()) {
            $statement = $db->prepare("DELETE FROM utente WHERE id_utente = ? AND ruolo = 'gestore'");
            $statement->bind_param('i', $managerId);
            $statement->execute();
        }

        $db->commit();
        $inTransaction = false;
        respond(200, ['ok' => true]);
    }

    if ($input['action'] === 'status') {
        if (!isset($input['status']) || !in_array($input['status'], ['attivo', 'onhold'], true)) {
            respond(400, ['error' => 'Stato non valido']);
        }
        $statement = $db->prepare('UPDATE evento SET status = ? WHERE id_evento = ?');
        $statement->bind_param('si', $input['status'], $input['id']);
    } else {
        $statement = $db->prepare("UPDATE utente u JOIN evento e ON e.id_gestore = u.id_utente
            SET u.password_hash = ? WHERE e.id_evento = ? AND u.ruolo = 'gestore'");
        $statement->bind_param('si', $hash, $input['id']);
    }
    $statement->execute();
    if ($statement->affected_rows === 0) {
        $check = $db->prepare("SELECT e.id_evento FROM evento e JOIN utente u ON u.id_utente = e.id_gestore
            WHERE e.id_evento = ? AND u.ruolo = 'gestore'");
        $check->bind_param('i', $input['id']);
        $check->execute();
        if (!$check->get_result()->fetch_assoc()) respond(404, ['error' => 'Evento o gestore non trovato']);
    }
    respond(200, ['ok' => true]);
} catch (mysqli_sql_exception $error) {
    if ($inTransaction) $db->rollback();
    if ($error->getCode() === 1062) {
        respond(409, ['error' => 'Nome evento o utente già utilizzato']);
    }
    error_log('Lucisgest eventi database error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
} catch (RuntimeException $error) {
    if ($inTransaction) $db->rollback();
    error_log('Lucisgest eventi error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
