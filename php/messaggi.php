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
if ($hasRequestedId) {
    if (($method === 'GET' && (!is_string($requestedId) || !preg_match('/^[0-9]{1,10}$/D', $requestedId)))
        || ($method === 'POST' && !is_int($requestedId))
        || $requestedId < 1 || $requestedId > 2147483647) {
        respond(400, ['error' => 'Evento non valido']);
    }
    $requestedId = (int) $requestedId;
}
if ($method === 'POST') {
    $text = $input['testo'] ?? null;
    $ids = $input['ids'] ?? null;
    if (!is_string($text) || !preg_match('/^.{1,2048}$/usD', trim($text))
        || !is_array($ids) || !array_is_list($ids) || count($ids) === 0) {
        respond(400, ['error' => 'Messaggio o selezione non validi']);
    }
    foreach ($ids as $id) {
        if (!is_string($id) || !preg_match('/^[1-9][0-9]{0,9}$/D', $id)
            || (strlen($id) === 10 && strcmp($id, '2147483647') > 0)) {
            respond(400, ['error' => 'Selezione non valida']);
        }
    }
    if (count(array_unique($ids)) !== count($ids)) respond(400, ['error' => 'Selezione non valida']);
    $text = trim($text);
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
        $statement = $db->prepare('SELECT id_evento FROM evento WHERE id_evento = ?');
        $statement->bind_param('i', $requestedId);
    } elseif ($user['ruolo'] === 'gestore') {
        $statement = $db->prepare('SELECT id_evento FROM evento WHERE id_gestore = ?');
        $statement->bind_param('i', $_SESSION['user_id']);
    } else {
        respond(403, ['error' => 'Operazione non autorizzata']);
    }
    $statement->execute();
    $event = $statement->get_result()->fetch_assoc();
    if (!$event) respond($isAdmin ? 404 : 403, ['error' => $isAdmin ? 'Evento non trovato' : 'Nessun evento associato al gestore']);
    $eventId = (int) $event['id_evento'];
    if (!$isAdmin && $requestedId !== null && $requestedId !== $eventId) {
        respond(403, ['error' => 'Evento non autorizzato']);
    }

    if ($method === 'POST') {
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
            respond(403, ['error' => 'Evento non autorizzato']);
        }
        $check = $db->prepare('SELECT id_scheda FROM scheda
            WHERE id_scheda = ? AND id_evento = ? FOR UPDATE');
        foreach ($ids as $id) {
            $check->bind_param('si', $id, $eventId);
            $check->execute();
            if (!$check->get_result()->fetch_assoc()) {
                $db->rollback();
                respond(409, ['error' => 'Una scheda selezionata non è più disponibile per questo evento']);
            }
        }
        $statement = $db->prepare('SELECT COUNT(*) AS totale FROM scheda WHERE id_evento = ?');
        $statement->bind_param('i', $eventId);
        $statement->execute();
        $total = (int) $statement->get_result()->fetch_assoc()['totale'];
        $recipients = count($ids) === $total ? ['-1'] : $ids;
        $insert = $db->prepare("INSERT INTO messaggi (id_scheda, id_evento, nome_personaggio, destinatario, testo)
            VALUES (0, ?, 'Narrazione', ?, ?)");
        foreach ($recipients as $recipient) {
            $insert->bind_param('iss', $eventId, $recipient, $text);
            $insert->execute();
        }
        $db->commit();
        $inTransaction = false;
        require_once __DIR__ . '/messaggi.inc.php';
        $failedNotifications = 0;
        foreach ($ids as $id) {
            try {
                if (!master2user((int) $id, $text, $db, $eventId)) $failedNotifications++;
            } catch (mysqli_sql_exception | RuntimeException | LogicException | JsonException |
                     Google\Exception | GuzzleHttp\Exception\GuzzleException $error) {
                $failedNotifications++;
                error_log('Lucisgest notifica push fallita per scheda ' . $id . ': ' . get_class($error));
            }
        }
        respond(201, ['ok' => true, 'notifiche_fallite' => $failedNotifications]);
    }

    $statement = $db->prepare("SELECT CAST(m.id_messaggio AS CHAR) AS id, m.ora, m.testo,
        IF(m.id_scheda = 0, 'Narrazione', m.nome_personaggio) AS mittente,
        CASE WHEN m.destinatario = -1 THEN 'Tutti'
             WHEN m.destinatario = 0 THEN 'Narrazione'
             WHEN s.id_scheda IS NOT NULL THEN CONCAT(s.nome_personaggio, ' (', s.userid, ')')
             ELSE CONCAT('Scheda ', m.destinatario) END AS destinatario
        FROM messaggi m LEFT JOIN scheda s ON s.id_scheda = m.destinatario AND s.id_evento = ?
        WHERE m.id_evento = ? ORDER BY m.ora DESC, m.id_messaggio DESC");
    $statement->bind_param('ii', $eventId, $eventId);
    $statement->execute();
    respond(200, ['messaggi' => $statement->get_result()->fetch_all(MYSQLI_ASSOC)]);
} catch (mysqli_sql_exception | UnexpectedValueException $error) {
    if ($inTransaction) $db->rollback();
    error_log('Lucisgest messaggi database error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
