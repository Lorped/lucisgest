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
$hasId = $method === 'GET' ? array_key_exists('id_evento', $_GET) : array_key_exists('id_evento', $input);
$requestedId = $method === 'GET' ? ($_GET['id_evento'] ?? null) : ($input['id_evento'] ?? null);
if ($hasId) {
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
    if (!$evento) respond($isAdmin ? 404 : 403, ['error' => 'Evento non disponibile']);
    $eventId = (int) $evento['id_evento'];
    if (!$isAdmin && $requestedId !== null && $requestedId !== $eventId) {
        respond(403, ['error' => 'Evento non autorizzato']);
    }

    if ($method === 'GET') {
        $statement = $db->prepare('SELECT id_scheda AS id, nome_personaggio, userid FROM scheda
            WHERE id_evento = ? ORDER BY nome_personaggio, userid, id_scheda');
        $statement->bind_param('i', $eventId);
        $statement->execute();
        $schede = $statement->get_result()->fetch_all(MYSQLI_ASSOC);
        foreach ($schede as &$scheda) $scheda['id'] = (string) $scheda['id'];
        unset($scheda);
        respond(200, ['evento' => $evento['nome'], 'schede' => $schede]);
    }

    $action = $input['action'] ?? null;
    if (!in_array($action, ['single', 'all'], true)) respond(400, ['error' => 'Operazione non valida']);
    if ($action === 'single') {
        $id = $input['id'] ?? null;
        $password = $input['password'] ?? null;
        if (!is_string($id) || !preg_match('/^[1-9][0-9]{0,19}$/D', $id)
            || (strlen($id) === 20 && strcmp($id, '18446744073709551615') > 0)
            || !is_string($password) || $password === '' || strlen($password) > 72
            || str_contains($password, "\0")) {
            respond(400, ['error' => 'Scheda o password non valida: la password deve contenere da 1 a 72 byte']);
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
        respond(403, ['error' => 'Evento non autorizzato']);
    }
    if ($action === 'single') {
        $statement = $db->prepare('SELECT id_scheda FROM scheda WHERE id_evento = ? AND id_scheda = ? FOR UPDATE');
        $statement->bind_param('is', $eventId, $id);
    } else {
        $statement = $db->prepare('SELECT id_scheda, userid FROM scheda WHERE id_evento = ? ORDER BY id_scheda FOR UPDATE');
        $statement->bind_param('i', $eventId);
    }
    $statement->execute();
    $rows = $statement->get_result()->fetch_all(MYSQLI_ASSOC);
    if (!$rows) {
        $db->rollback();
        $inTransaction = false;
        respond(404, ['error' => $action === 'single' ? 'Personaggio non trovato' : 'Nessun personaggio disponibile']);
    }
    $generated = [];
    $update = $db->prepare('UPDATE scheda SET password_hash = ? WHERE id_evento = ? AND id_scheda = ?');
    foreach ($rows as $row) {
        if ($action === 'all') {
            if (strlen($row['userid']) > 67 || str_contains($row['userid'], "\0")) {
                $db->rollback();
                $inTransaction = false;
                respond(400, ['error' => 'Un userid è troppo lungo per generare una password di massimo 72 byte']);
            }
            $password = $row['userid'] . '-' . sprintf('%04d', random_int(0, 9999));
            $generated[] = ['userid' => $row['userid'], 'password' => $password];
        }
        $hash = password_hash($password, PASSWORD_DEFAULT);
        if ($hash === false) throw new RuntimeException('Impossibile generare hash password');
        $rowId = (string) $row['id_scheda'];
        $update->bind_param('sis', $hash, $eventId, $rowId);
        $update->execute();
    }
    $db->commit();
    $inTransaction = false;
    respond(200, $action === 'all' ? ['passwords' => $generated] : ['ok' => true]);
} catch (mysqli_sql_exception | RuntimeException | Random\RandomException $error) {
    if ($inTransaction) $db->rollback();
    error_log('Lucisgest password error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
