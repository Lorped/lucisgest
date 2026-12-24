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
if (!in_array($method, ['GET', 'POST'], true)) respond(405, ['error' => 'Metodo non consentito']);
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

$input = $method === 'POST' ? json_decode(file_get_contents('php://input'), true) : null;
if ($method === 'POST' && !is_array($input)) respond(400, ['error' => 'Dati non validi']);
$hasRequestedId = $method === 'GET' ? array_key_exists('id_evento', $_GET) : array_key_exists('id_evento', $input);
$requestedId = $method === 'GET' ? ($_GET['id_evento'] ?? null) : ($input['id_evento'] ?? null);
if ($hasRequestedId && $requestedId === null) respond(400, ['error' => 'Evento non valido']);
if ($requestedId !== null) {
    if (($method === 'GET' && (!is_string($requestedId) || !preg_match('/^[0-9]{1,10}$/D', $requestedId)))
        || ($method === 'POST' && !is_int($requestedId))
        || $requestedId < 1 || $requestedId > 4294967295) {
        respond(400, ['error' => 'Evento non valido']);
    }
    $requestedId = (int) $requestedId;
}

$inTransaction = false;
try {
    require __DIR__ . '/db2.inc.php';
    $statement = $db->prepare('SELECT ruolo FROM utente WHERE id_utente = ?');
    $statement->bind_param('i', $_SESSION['user_id']);
    $statement->execute();
    $user = $statement->get_result()->fetch_assoc();
    if (!$user) respond(401, ['error' => 'Autenticazione richiesta']);
    $isAdmin = $user['ruolo'] === 'amministratore';
    if ($isAdmin) {
        if ($requestedId === null) respond(400, ['error' => 'Seleziona un evento']);
        $statement = $db->prepare('SELECT id_evento, nome FROM evento WHERE id_evento = ?');
        $statement->bind_param('i', $requestedId);
    } elseif ($user['ruolo'] === 'gestore') {
        $statement = $db->prepare('SELECT id_evento, nome FROM evento WHERE id_gestore = ?');
        $statement->bind_param('i', $_SESSION['user_id']);
    } else {
        respond(403, ['error' => 'Operazione non autorizzata']);
    }
    $statement->execute();
    $evento = $statement->get_result()->fetch_assoc();
    if (!$evento) respond($isAdmin ? 404 : 403, ['error' => $isAdmin ? 'Evento non trovato' : 'Nessun evento associato al gestore']);
    $eventId = (int) $evento['id_evento'];
    if (!$isAdmin && $requestedId !== null && $requestedId !== $eventId) {
        respond(403, ['error' => 'Evento non autorizzato']);
    }

    if ($method === 'GET') {
        $statement = $db->prepare('SELECT id_oggetto AS id, barcode, nomeoggetto AS nome, descrizione
            FROM oggetto WHERE id_evento = ? ORDER BY id_oggetto DESC');
        $statement->bind_param('i', $eventId);
        $statement->execute();
        $oggetti = $statement->get_result()->fetch_all(MYSQLI_ASSOC);
        foreach ($oggetti as &$oggetto) $oggetto['id'] = (int) $oggetto['id'];
        unset($oggetto);
        respond(200, ['evento' => $evento['nome'], 'oggetti' => $oggetti]);
    }

    $action = $input['action'] ?? 'create';
    if (!in_array($action, ['create', 'delete'], true)) respond(400, ['error' => 'Operazione non valida']);
    if ($action === 'delete') {
        if (!isset($input['id']) || !is_int($input['id']) || $input['id'] < 1 || $input['id'] > 2147483647) {
            respond(400, ['error' => 'Oggetto non valido']);
        }
    } else {
        if (!isset($input['nome'], $input['descrizione']) || !is_string($input['nome']) || !is_string($input['descrizione'])) {
            respond(400, ['error' => 'Nome o descrizione non validi']);
        }
        $nome = trim($input['nome']);
        $descrizione = trim($input['descrizione']);
        if (!preg_match('/^.{1,1024}$/usD', $nome) || !preg_match('/^.{1,16000}$/usD', $descrizione)
            || strlen($descrizione) > 65535) {
            respond(400, ['error' => 'Inserisci un nome e una descrizione validi']);
        }
    }

    $db->begin_transaction();
    $inTransaction = true;
    if ($isAdmin) {
        $statement = $db->prepare('SELECT id_evento FROM evento WHERE id_evento = ? FOR UPDATE');
        $statement->bind_param('i', $eventId);
    } else {
        $statement = $db->prepare('SELECT id_evento FROM evento WHERE id_evento = ? AND id_gestore = ? FOR UPDATE');
        $statement->bind_param('ii', $eventId, $_SESSION['user_id']);
    }
    $statement->execute();
    if (!$statement->get_result()->fetch_assoc()) {
        $db->rollback();
        $inTransaction = false;
        respond(409, ['error' => 'Evento non disponibile']);
    }

    if ($action === 'delete') {
        $statement = $db->prepare('SELECT id_oggetto FROM oggetto WHERE id_oggetto = ? AND id_evento = ? FOR UPDATE');
        $statement->bind_param('ii', $input['id'], $eventId);
        $statement->execute();
        if (!$statement->get_result()->fetch_assoc()) {
            $db->rollback();
            $inTransaction = false;
            respond(404, ['error' => 'Oggetto non trovato']);
        }
        $statement = $db->prepare('DELETE FROM opzione_oggetto WHERE id_oggetto = ?');
        $statement->bind_param('i', $input['id']);
        $statement->execute();
        $statement = $db->prepare('DELETE FROM oggetto WHERE id_oggetto = ? AND id_evento = ?');
        $statement->bind_param('ii', $input['id'], $eventId);
        $statement->execute();
        $db->commit();
        $inTransaction = false;
        respond(200, ['ok' => true]);
    }

    $statement = $db->prepare('INSERT INTO oggetto (id_evento, barcode, nomeoggetto, descrizione) VALUES (?, ?, ?, ?)');
    for ($attempt = 0; $attempt < 10; $attempt++) {
        $barcode = (string) rand(100000000000, 999999999999);
        try {
            $statement->bind_param('isss', $eventId, $barcode, $nome, $descrizione);
            $statement->execute();
            $id = $db->insert_id;
            $db->commit();
            $inTransaction = false;
            respond(201, ['id' => $id, 'barcode' => $barcode]);
        } catch (mysqli_sql_exception $error) {
            if ($error->getCode() !== 1062) throw $error;
        }
    }
    $db->rollback();
    $inTransaction = false;
    error_log('Lucisgest oggetti: unable to generate a unique barcode');
    respond(503, ['error' => 'Impossibile generare un barcode univoco. Riprova']);
} catch (mysqli_sql_exception $error) {
    if ($inTransaction) $db->rollback();
    error_log('Lucisgest oggetti database error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
