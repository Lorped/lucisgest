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
        || $requestedId < 1 || $requestedId > 4294967295) {
        respond(400, ['error' => 'Evento non valido']);
    }
    $requestedId = (int) $requestedId;
}

function nextNumber(mysqli $db, int $eventId): int
{
    $statement = $db->prepare('SELECT userid FROM scheda WHERE id_evento = ?');
    $statement->bind_param('i', $eventId);
    $statement->execute();
    $max = 0;
    foreach ($statement->get_result() as $row) {
        if (preg_match('/^ev' . $eventId . '-id([1-9][0-9]*)$/D', $row['userid'], $matches)) {
            if (strlen($matches[1]) > 16
                || (strlen($matches[1]) === 16 && strcmp($matches[1], '9007199254740991') >= 0)) {
                throw new UnexpectedValueException('Progressivo scheda esaurito');
            }
            $max = max($max, (int) $matches[1]);
        }
    }
    return $max + 1;
}

function rejectWrite(mysqli $db, int $status, string $message): never
{
    $db->rollback();
    respond($status, ['error' => $message]);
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

    if ($method === 'POST') {
        if (($input['action'] ?? null) === 'delete') {
            $ids = $input['ids'] ?? null;
            if (!is_array($ids) || !array_is_list($ids) || count($ids) === 0) {
                respond(400, ['error' => 'Selezione non valida']);
            }
            foreach ($ids as $id) {
                if (!is_string($id) || !preg_match('/^[1-9][0-9]{0,19}$/D', $id)
                    || (strlen($id) === 20 && strcmp($id, '18446744073709551615') > 0)) {
                    respond(400, ['error' => 'Selezione non valida']);
                }
            }
            if (count(array_unique($ids)) !== count($ids)) respond(400, ['error' => 'Selezione non valida']);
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
            if (!$statement->get_result()->fetch_assoc()) rejectWrite($db, 403, 'Evento non autorizzato');

            $check = $db->prepare('SELECT id_scheda FROM scheda
                WHERE id_scheda = CAST(? AS UNSIGNED) AND id_evento = ? FOR UPDATE');
            foreach ($ids as $id) {
                $check->bind_param('si', $id, $eventId);
                $check->execute();
                if (!$check->get_result()->fetch_assoc()) {
                    rejectWrite($db, 409, 'Una scheda selezionata non è più disponibile per questo evento');
                }
            }
            $messages = $db->prepare('DELETE FROM messaggi WHERE id_scheda = CAST(? AS UNSIGNED)
                OR (id_evento = ? AND destinatario > 0 AND CAST(destinatario AS UNSIGNED) = CAST(? AS UNSIGNED))');
            $values = $db->prepare('DELETE FROM valore_scheda WHERE id_scheda = CAST(? AS UNSIGNED) AND id_evento = ?');
            $sheets = $db->prepare('DELETE FROM scheda WHERE id_scheda = CAST(? AS UNSIGNED) AND id_evento = ?');
            foreach ($ids as $id) {
                $messages->bind_param('sis', $id, $eventId, $id);
                $messages->execute();
                $values->bind_param('si', $id, $eventId);
                $values->execute();
                $sheets->bind_param('si', $id, $eventId);
                $sheets->execute();
            }
            $db->commit();
            $inTransaction = false;
            respond(200, ['ok' => true]);
        }
        $personaggio = $input['nome_personaggio'] ?? null;
        $giocatore = $input['nome_giocatore'] ?? null;
        $valori = $input['valori'] ?? null;
        if (!is_string($personaggio) || !preg_match('/^.{1,150}$/usD', trim($personaggio))
            || ($giocatore !== null && (!is_string($giocatore) || !preg_match('/^.{1,150}$/usD', trim($giocatore))))
            || !is_array($valori)) {
            respond(400, ['error' => 'Dati della scheda non validi']);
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
        if (!$statement->get_result()->fetch_assoc()) rejectWrite($db, 403, 'Evento non autorizzato');
    }

    $statement = $db->prepare('SELECT id_campo AS id, nome, tipo, minimo, massimo FROM campo_evento
        WHERE id_evento = ? ORDER BY posizione, id_campo');
    $statement->bind_param('i', $eventId);
    $statement->execute();
    $campi = $statement->get_result()->fetch_all(MYSQLI_ASSOC);
    foreach ($campi as &$campo) {
        if (!in_array($campo['tipo'], ['N', 'O', 'L', 'A'], true)) {
            throw new UnexpectedValueException('Tipo campo non valido');
        }
        $campo['id'] = (int) $campo['id'];
        $campo['opzioni'] = [];
    }
    unset($campo);
    $statement = $db->prepare('SELECT o.id_campo, o.id_opzione, o.etichetta FROM opzione_campo o
        JOIN campo_evento c ON c.id_campo = o.id_campo
        WHERE c.id_evento = ? ORDER BY o.posizione, o.id_opzione');
    $statement->bind_param('i', $eventId);
    $statement->execute();
    $options = [];
    foreach ($statement->get_result() as $row) {
        $options[$row['id_campo']][] = ['id' => (int) $row['id_opzione'], 'etichetta' => $row['etichetta']];
    }
    foreach ($campi as &$campo) $campo['opzioni'] = $options[$campo['id']] ?? [];
    unset($campo);

    if ($method === 'POST') {
        if (count($valori) !== count($campi)) rejectWrite($db, 400, 'Compila tutti i campi della scheda');
        foreach ($campi as $campo) {
            $id = $campo['id'];
            if (!array_key_exists($id, $valori)) rejectWrite($db, 400, 'Compila tutti i campi della scheda');
            $value = $valori[$id];
            if ($campo['tipo'] === 'A') {
                if (!is_bool($value)) rejectWrite($db, 400, 'Valore non valido per ' . $campo['nome']);
            } elseif ($campo['tipo'] === 'N') {
                if (!is_int($value) || $value < $campo['minimo'] || $value > $campo['massimo']) {
                    rejectWrite($db, 400, 'Valore non valido per ' . $campo['nome']);
                }
            } elseif ($campo['tipo'] === 'O') {
                if ($value !== null && (!is_int($value) || $value < 0 || $value > $campo['massimo'])) {
                    rejectWrite($db, 400, 'Valore non valido per ' . $campo['nome']);
                }
            } elseif (!is_int($value) || !in_array($value, array_column($campo['opzioni'], 'id'), true)) {
                rejectWrite($db, 400, 'Valore non valido per ' . $campo['nome']);
            }
        }
        $numero = nextNumber($db, $eventId);
        $userid = 'ev' . $eventId . '-id' . $numero;
        $personaggio = trim($personaggio);
        $giocatore = $giocatore === null ? 'Player' . $numero : trim($giocatore);
        $passwordHash = password_hash((string) random_int(1000000000000000, 9999999999999999), PASSWORD_DEFAULT);
        if ($passwordHash === false) throw new UnexpectedValueException('Impossibile generare la password');
        $statement = $db->prepare('INSERT INTO scheda (id_evento, nome_personaggio, nome_giocatore, userid, password_hash)
            VALUES (?, ?, ?, ?, ?)');
        $statement->bind_param('issss', $eventId, $personaggio, $giocatore, $userid, $passwordHash);
        $statement->execute();
        $sheetId = $db->insert_id;
        $statement = $db->prepare('INSERT INTO valore_scheda
            (id_scheda, id_evento, id_campo, tipo, valore_numerico, id_opzione) VALUES (?, ?, ?, ?, ?, ?)');
        foreach ($campi as $campo) {
            $id = $campo['id'];
            $tipo = $campo['tipo'];
            if (($tipo === 'A' && !$valori[$id]) || ($tipo === 'O' && $valori[$id] === null)) continue;
            $numeroValore = in_array($tipo, ['N', 'O'], true) ? $valori[$id] : null;
            $opzione = $tipo === 'L' ? $valori[$id] : null;
            $statement->bind_param('iiisii', $sheetId, $eventId, $id, $tipo, $numeroValore, $opzione);
            $statement->execute();
        }
        $statement = $db->prepare('UPDATE evento SET configurazione_bloccata = 1 WHERE id_evento = ?');
        $statement->bind_param('i', $eventId);
        $statement->execute();
        $db->commit();
        $inTransaction = false;
        respond(201, ['ok' => true]);
    }

    $statement = $db->prepare("SELECT id, nome_personaggio, userid, nome_giocatore
        FROM (SELECT id_scheda AS id, nome_personaggio, userid, nome_giocatore,
            CASE WHEN REGEXP_LIKE(userid, CONCAT('^ev', id_evento, '-id[1-9][0-9]*$'), 'c')
                THEN SUBSTRING_INDEX(userid, '-id', -1) END AS progressivo
            FROM scheda WHERE id_evento = ?) AS elenco
        ORDER BY progressivo IS NULL, CHAR_LENGTH(progressivo), progressivo, userid, id");
    $statement->bind_param('i', $eventId);
    $statement->execute();
    $schede = [];
    foreach ($statement->get_result() as $row) {
        $id = (string) $row['id'];
        $schede[$id] = [
            'id' => $id,
            'nome_personaggio' => $row['nome_personaggio'],
            'userid' => $row['userid'],
            'nome_giocatore' => $row['nome_giocatore'],
            'valori' => [],
        ];
    }
    $statement = $db->prepare("SELECT v.id_scheda, v.id_campo, v.tipo, v.valore_numerico, o.etichetta
        FROM valore_scheda v
        JOIN scheda s ON s.id_scheda = v.id_scheda AND s.id_evento = v.id_evento
        JOIN campo_evento c ON c.id_campo = v.id_campo AND c.id_evento = v.id_evento AND c.tipo = v.tipo
        LEFT JOIN opzione_campo o ON o.id_campo = v.id_campo AND o.id_opzione = v.id_opzione
        WHERE v.id_evento = ?");
    $statement->bind_param('i', $eventId);
    $statement->execute();
    foreach ($statement->get_result() as $row) {
        $id = (string) $row['id_scheda'];
        if (!isset($schede[$id])) continue;
        $valore = match ($row['tipo']) {
            'A' => 'Sì',
            'L' => $row['etichetta'] ?? 'Valore non disponibile',
            'N' => $row['valore_numerico'],
            'O' => $row['valore_numerico'],
            default => throw new UnexpectedValueException('Tipo valore non valido'),
        };
        $schede[$id]['valori'][$row['id_campo']] = $valore;
    }
    foreach ($schede as &$scheda) $scheda['valori'] = (object) $scheda['valori'];
    unset($scheda);
    respond(200, ['evento' => $evento['nome'], 'campi' => $campi, 'schede' => array_values($schede),
        'prossimo_numero' => nextNumber($db, $eventId)]);
} catch (mysqli_sql_exception | UnexpectedValueException | Random\RandomException $error) {
    if ($inTransaction) $db->rollback();
    error_log('Lucisgest utenti database error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
