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
$action = $_GET['action'] ?? '';
if (!in_array($method, ['GET', 'POST'], true) || ($action !== '' && $action !== 'logout')) {
    respond(405, ['error' => 'Metodo non consentito']);
}
if ($action === 'logout' && $method !== 'POST') {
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

if ($action === 'logout') {
    $_SESSION = [];
    $params = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires' => time() - 3600,
        'path' => $params['path'],
        'secure' => $params['secure'],
        'httponly' => $params['httponly'],
        'samesite' => $params['samesite'],
    ]);
    session_destroy();
    respond(200, ['ok' => true]);
}

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input) || !isset($input['userid'], $input['password'])
        || !is_string($input['userid']) || !is_string($input['password'])
        || $input['userid'] === '' || strlen($input['userid']) > 400
        || $input['password'] === '' || strlen($input['password']) > 4096) {
        respond(400, ['error' => 'Credenziali non valide']);
    }
} elseif (!isset($_SESSION['user_id']) || !is_int($_SESSION['user_id'])) {
    respond(401, ['error' => 'Autenticazione richiesta']);
}

try {
    require __DIR__ . '/db2.inc.php';
    if ($method === 'POST') {
        $statement = $db->prepare('SELECT id_utente, userid, ruolo, password_hash FROM utente WHERE userid = ?');
        $statement->bind_param('s', $input['userid']);
    } else {
        $statement = $db->prepare('SELECT id_utente, userid, ruolo FROM utente WHERE id_utente = ?');
        $statement->bind_param('i', $_SESSION['user_id']);
    }
    $statement->execute();
    $user = $statement->get_result()->fetch_assoc();
    if (!$user || ($method === 'POST' && !password_verify($input['password'], $user['password_hash']))) {
        if ($method === 'GET') {
            $_SESSION = [];
        }
        respond(401, ['error' => 'Credenziali non valide']);
    }
    if ($method === 'POST') {
        if ($user['ruolo'] === 'gestore') {
            $statement = $db->prepare("SELECT 1 FROM evento WHERE id_gestore = ? AND status = 'onhold'");
            $statement->bind_param('i', $user['id_utente']);
            $statement->execute();
            if ($statement->get_result()->fetch_row()) {
                respond(403, ['error' => 'Evento in sospeso', 'code' => 'EVENTO_ONHOLD']);
            }
        }
        session_regenerate_id(true);
        $_SESSION['user_id'] = $user['id_utente'];
    }
    respond(200, ['user' => [
        'id' => $user['id_utente'],
        'userid' => $user['userid'],
        'ruolo' => $user['ruolo'],
    ]]);
} catch (mysqli_sql_exception $error) {
    error_log('Lucisgest authentication database error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
