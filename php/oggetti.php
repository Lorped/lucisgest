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
        || $requestedId < 1 || $requestedId > 2147483647) {
        respond(400, ['error' => 'Evento non valido']);
    }
    $requestedId = (int) $requestedId;
}
$objectId = $_GET['id'] ?? null;
if ($method === 'GET' && array_key_exists('id', $_GET)) {
    if (!is_string($objectId) || !preg_match('/^[0-9]{1,10}$/D', $objectId)
        || $objectId < 1 || $objectId > 2147483647) {
        respond(400, ['error' => 'Oggetto non valido']);
    }
    $objectId = (int) $objectId;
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
        if ($objectId !== null) {
            $statement = $db->prepare('SELECT id_oggetto AS id, barcode, nomeoggetto AS nome, descrizione,
                domanda, r1, r2, enigma, soluzione, premio
                FROM oggetto WHERE id_oggetto = ? AND id_evento = ?');
            $statement->bind_param('ii', $objectId, $eventId);
            $statement->execute();
            $oggetto = $statement->get_result()->fetch_assoc();
            if (!$oggetto) respond(404, ['error' => 'Oggetto non trovato']);
            $oggetto['id'] = (int) $oggetto['id'];
            $statement = $db->prepare("SELECT id_campo AS id, nome, tipo, minimo, massimo FROM campo_evento
                WHERE id_evento = ? AND tipo IN ('N', 'O') ORDER BY posizione, id_campo");
            $statement->bind_param('i', $eventId);
            $statement->execute();
            $campi = $statement->get_result()->fetch_all(MYSQLI_ASSOC);
            foreach ($campi as &$campo) {
                $campo['id'] = (int) $campo['id'];
                $campo['minimo'] = (int) $campo['minimo'];
                $campo['massimo'] = (int) $campo['massimo'];
            }
            unset($campo);
            $statement = $db->prepare("SELECT id_campo AS id, nome FROM campo_evento
                WHERE id_evento = ? AND tipo = 'A' ORDER BY posizione, id_campo");
            $statement->bind_param('i', $eventId);
            $statement->execute();
            $attributi = $statement->get_result()->fetch_all(MYSQLI_ASSOC);
            foreach ($attributi as &$attributo) $attributo['id'] = (int) $attributo['id'];
            unset($attributo);
            $statement = $db->prepare("SELECT c.id_campo, c.nome, l.id_opzione, l.etichetta
                FROM campo_evento c LEFT JOIN opzione_campo l ON l.id_campo = c.id_campo
                WHERE c.id_evento = ? AND c.tipo = 'L'
                ORDER BY c.posizione, c.id_campo, l.posizione, l.id_opzione");
            $statement->bind_param('i', $eventId);
            $statement->execute();
            $liste = [];
            foreach ($statement->get_result() as $row) {
                $id = (int) $row['id_campo'];
                if (!isset($liste[$id])) $liste[$id] = ['id' => $id, 'nome' => $row['nome'], 'valori' => []];
                if ($row['id_opzione'] !== null) {
                    $liste[$id]['valori'][] = ['id' => (int) $row['id_opzione'], 'etichetta' => $row['etichetta']];
                }
            }
            $statement = $db->prepare("SELECT o.id_opzione AS id, o.id_campo, COALESCE(c.nome, 'Campo non disponibile') AS campo,
                c.tipo, o.valore, l.etichetta AS valore_etichetta, o.testo_opzione AS testo FROM opzione_oggetto o
                LEFT JOIN campo_evento c ON c.id_campo = o.id_campo AND c.id_evento = ?
                LEFT JOIN opzione_campo l ON c.tipo = 'L' AND l.id_campo = c.id_campo AND l.id_opzione = o.valore
                WHERE o.id_oggetto = ? ORDER BY o.id_opzione");
            $statement->bind_param('ii', $eventId, $objectId);
            $statement->execute();
            $opzioni = $statement->get_result()->fetch_all(MYSQLI_ASSOC);
            foreach ($opzioni as &$opzione) {
                $opzione['id'] = (int) $opzione['id'];
                $opzione['id_campo'] = (int) $opzione['id_campo'];
                $opzione['valore'] = (int) $opzione['valore'];
            }
            unset($opzione);
            $statement = $db->prepare('SELECT g.id_gruppo AS id, g.nomegruppo AS nome, g.completamento
                FROM gruppi_oggetti g
                JOIN gruppi_oggetti_membri m ON m.id_gruppo = g.id_gruppo
                WHERE g.id_evento = ? AND m.id_oggetto = ? LIMIT 1');
            $statement->bind_param('ii', $eventId, $objectId);
            $statement->execute();
            $frammento = $statement->get_result()->fetch_assoc();
            if ($frammento) {
                $frammento['id'] = (int) $frammento['id'];
                $statement = $db->prepare('SELECT o.id_oggetto AS id, o.nomeoggetto AS nome
                    FROM gruppi_oggetti_membri m JOIN oggetto o ON o.id_oggetto = m.id_oggetto
                    WHERE m.id_gruppo = ? AND o.id_evento = ? ORDER BY o.id_oggetto');
                $statement->bind_param('ii', $frammento['id'], $eventId);
                $statement->execute();
                $frammento['membri'] = $statement->get_result()->fetch_all(MYSQLI_ASSOC);
                foreach ($frammento['membri'] as &$membro) $membro['id'] = (int) $membro['id'];
                unset($membro);
            }
            $statement = $db->prepare('SELECT o.id_oggetto AS id, o.nomeoggetto AS nome FROM oggetto o
                WHERE o.id_evento = ? AND o.id_oggetto <> ?
                    AND NOT EXISTS (SELECT 1 FROM gruppi_oggetti_membri m WHERE m.id_oggetto = o.id_oggetto)
                ORDER BY o.nomeoggetto, o.id_oggetto');
            $statement->bind_param('ii', $eventId, $objectId);
            $statement->execute();
            $oggettiCollegabili = $statement->get_result()->fetch_all(MYSQLI_ASSOC);
            foreach ($oggettiCollegabili as &$collegabile) $collegabile['id'] = (int) $collegabile['id'];
            unset($collegabile);
            respond(200, ['evento' => $evento['nome'], 'oggetto' => $oggetto,
                'campi_numerici' => $campi, 'attributi' => $attributi, 'liste' => array_values($liste),
                'opzioni' => $opzioni, 'frammento' => $frammento, 'oggetti_collegabili' => $oggettiCollegabili]);
        }
        $statement = $db->prepare('SELECT id_oggetto AS id, barcode, nomeoggetto AS nome, descrizione,
            domanda, r1, r2, enigma, soluzione, premio
            FROM oggetto WHERE id_evento = ? ORDER BY id_oggetto DESC');
        $statement->bind_param('i', $eventId);
        $statement->execute();
        $oggetti = $statement->get_result()->fetch_all(MYSQLI_ASSOC);
        $objectIndexes = [];
        foreach ($oggetti as $index => &$oggetto) {
            $oggetto['id'] = (int) $oggetto['id'];
            $oggetto['opzioni'] = [];
            $objectIndexes[$oggetto['id']] = $index;
        }
        unset($oggetto);
        $statement = $db->prepare("SELECT o.id_oggetto, o.id_opzione AS id, o.id_campo,
            COALESCE(c.nome, 'Campo non disponibile') AS campo, c.tipo, o.valore, l.etichetta AS valore_etichetta, o.testo_opzione AS testo
            FROM opzione_oggetto o
            JOIN oggetto g ON g.id_oggetto = o.id_oggetto
            LEFT JOIN campo_evento c ON c.id_campo = o.id_campo AND c.id_evento = g.id_evento
            LEFT JOIN opzione_campo l ON c.tipo = 'L' AND l.id_campo = c.id_campo AND l.id_opzione = o.valore
            WHERE g.id_evento = ? ORDER BY o.id_opzione");
        $statement->bind_param('i', $eventId);
        $statement->execute();
        foreach ($statement->get_result() as $opzione) {
            $id = (int) $opzione['id_oggetto'];
            if (!isset($objectIndexes[$id])) continue;
            unset($opzione['id_oggetto']);
            $opzione['id'] = (int) $opzione['id'];
            $opzione['id_campo'] = (int) $opzione['id_campo'];
            $opzione['valore'] = (int) $opzione['valore'];
            $oggetti[$objectIndexes[$id]]['opzioni'][] = $opzione;
        }
        $statement = $db->prepare('SELECT g.id_gruppo AS id, g.nomegruppo AS nome, g.completamento,
            membro.id_oggetto AS id_elemento, oggetto_membro.nomeoggetto AS nome_elemento
            FROM gruppi_oggetti g
            JOIN gruppi_oggetti_membri membro ON membro.id_gruppo = g.id_gruppo
            JOIN oggetto oggetto_membro ON oggetto_membro.id_oggetto = membro.id_oggetto
                AND oggetto_membro.id_evento = g.id_evento
            WHERE g.id_evento = ? ORDER BY g.id_gruppo, oggetto_membro.id_oggetto');
        $statement->bind_param('i', $eventId);
        $statement->execute();
        $frammenti = [];
        $gruppiOggetto = [];
        foreach ($statement->get_result() as $row) {
            $groupId = (int) $row['id'];
            if (!isset($frammenti[$groupId])) {
                $frammenti[$groupId] = [
                    'id' => $groupId,
                    'nome' => $row['nome'],
                    'completamento' => $row['completamento'],
                    'membri' => [],
                ];
            }
            $elementId = (int) $row['id_elemento'];
            $gruppiOggetto[$elementId] = $groupId;
            if (!isset($frammenti[$groupId]['membri'][$elementId])) {
                $frammenti[$groupId]['membri'][$elementId] = [
                    'id' => $elementId,
                    'nome' => $row['nome_elemento'],
                ];
            }
        }
        foreach ($oggetti as &$oggetto) {
            $groupId = $gruppiOggetto[$oggetto['id']] ?? null;
            $oggetto['frammento'] = $groupId === null ? null : [
                ...$frammenti[$groupId],
                'membri' => array_values($frammenti[$groupId]['membri']),
            ];
        }
        unset($oggetto);
        respond(200, ['evento' => $evento['nome'], 'oggetti' => $oggetti]);
    }

    $action = $input['action'] ?? 'create';
    if (!in_array($action, ['create', 'update', 'delete', 'add_option', 'delete_option', 'create_fragment', 'delete_fragment'], true)) {
        respond(400, ['error' => 'Operazione non valida']);
    }
    if ($action !== 'create') {
        if (!isset($input['id']) || !is_int($input['id']) || $input['id'] < 1 || $input['id'] > 2147483647) {
            respond(400, ['error' => 'Oggetto non valido']);
        }
    }
    if (in_array($action, ['create', 'update'], true)) {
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
    if ($action === 'update') {
        foreach (['domanda', 'r1', 'r2', 'enigma', 'soluzione', 'premio'] as $field) {
            if (!array_key_exists($field, $input)
                || ($input[$field] !== null && (!is_string($input[$field])
                    || !preg_match('/^.{1,1024}$/usD', trim($input[$field]))))) {
                respond(400, ['error' => 'Domanda, risposte, enigma, soluzione o premio non validi']);
            }
            $input[$field] = $input[$field] === null ? null : trim($input[$field]);
        }
    }
    if ($action === 'add_option') {
        if (!isset($input['id_campo'], $input['testo'])
            || !is_int($input['id_campo']) || $input['id_campo'] < 1 || $input['id_campo'] > 4294967295
            || (array_key_exists('valore', $input)
                && (!is_int($input['valore']) || $input['valore'] < 0 || $input['valore'] > 4294967295))
            || !is_string($input['testo']) || !preg_match('/^.{1,1024}$/usD', trim($input['testo']))) {
            respond(400, ['error' => 'Inserisci campo e testo validi']);
        }
        $testo = trim($input['testo']);
    }
    if ($action === 'delete_option'
        && (!isset($input['id_opzione']) || !is_int($input['id_opzione'])
            || $input['id_opzione'] < 1 || $input['id_opzione'] > 2147483647)) {
        respond(400, ['error' => 'Opzione non valida']);
    }
    if ($action === 'create_fragment') {
        if (!isset($input['other_ids'], $input['nomegruppo'], $input['completamento']) || !is_array($input['other_ids'])
            || !array_is_list($input['other_ids']) || count($input['other_ids']) < 1
            || !is_string($input['nomegruppo'])
            || !preg_match('/^.{1,150}$/usD', trim($input['nomegruppo']))
            || !is_string($input['completamento'])
            || !preg_match('/^.{1,1024}$/usD', trim($input['completamento']))) {
            respond(400, ['error' => 'Inserisci un nome gruppo e un completamento validi e seleziona almeno un altro oggetto']);
        }
        $groupName = trim($input['nomegruppo']);
        $completion = trim($input['completamento']);
        $otherIdsSeen = [];
        foreach ($input['other_ids'] as $otherId) {
            if (!is_int($otherId) || $otherId < 1 || $otherId > 2147483647
                || $otherId === $input['id'] || isset($otherIdsSeen[$otherId])) {
                respond(400, ['error' => 'Selezione degli oggetti non valida']);
            }
            $otherIdsSeen[$otherId] = true;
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

    if ($action !== 'create') {
        $statement = $db->prepare('SELECT id_oggetto FROM oggetto WHERE id_oggetto = ? AND id_evento = ? FOR UPDATE');
        $statement->bind_param('ii', $input['id'], $eventId);
        $statement->execute();
        $oggettoTarget = $statement->get_result()->fetch_assoc();
        if (!$oggettoTarget) {
            $db->rollback();
            $inTransaction = false;
            respond(404, ['error' => 'Oggetto non trovato']);
        }
    }
    if ($action === 'create_fragment') {
        $memberIds = array_merge([$input['id']], $input['other_ids']);
        $placeholders = implode(',', array_fill(0, count($memberIds), '?'));
        $values = array_merge([$eventId], $memberIds);
        $statement = $db->prepare("SELECT id_oggetto, nomeoggetto FROM oggetto
            WHERE id_evento = ? AND id_oggetto IN ($placeholders) ORDER BY id_oggetto FOR UPDATE");
        $parameters = [str_repeat('i', count($values))];
        foreach ($values as $index => $value) $parameters[] = &$values[$index];
        call_user_func_array([$statement, 'bind_param'], $parameters);
        $statement->execute();
        $members = [];
        foreach ($statement->get_result() as $row) {
            $members[] = ['id' => (int) $row['id_oggetto'], 'nome' => $row['nomeoggetto']];
        }
        if (count($members) !== count($memberIds)) {
            $db->rollback();
            $inTransaction = false;
            respond(409, ['error' => 'Uno o più oggetti non appartengono a questo evento']);
        }
        $statement = $db->prepare("SELECT id_oggetto FROM gruppi_oggetti_membri
            WHERE id_oggetto IN ($placeholders) FOR UPDATE");
        $values = $memberIds;
        $parameters = [str_repeat('i', count($values))];
        foreach ($values as $index => $value) $parameters[] = &$values[$index];
        call_user_func_array([$statement, 'bind_param'], $parameters);
        $statement->execute();
        if ($statement->get_result()->num_rows > 0) {
            $db->rollback();
            $inTransaction = false;
            respond(409, ['error' => 'Uno o più oggetti appartengono già a un gruppo confermato']);
        }
        $statement = $db->prepare('INSERT INTO gruppi_oggetti (id_evento, nomegruppo, completamento)
            VALUES (?, ?, ?)');
        $statement->bind_param('iss', $eventId, $groupName, $completion);
        $statement->execute();
        $groupId = $db->insert_id;
        $statement = $db->prepare('INSERT INTO gruppi_oggetti_membri (id_gruppo, id_oggetto) VALUES (?, ?)');
        foreach ($memberIds as $memberId) {
            $statement->bind_param('ii', $groupId, $memberId);
            $statement->execute();
        }
        $db->commit();
        $inTransaction = false;
        respond(201, ['frammento' => [
            'id' => $groupId,
            'nome' => $groupName,
            'completamento' => $completion,
            'membri' => $members,
        ]]);
    }
    if ($action === 'delete_fragment') {
        $statement = $db->prepare('SELECT g.id_gruppo FROM gruppi_oggetti g
            JOIN gruppi_oggetti_membri m ON m.id_gruppo = g.id_gruppo
            WHERE g.id_evento = ? AND m.id_oggetto = ? FOR UPDATE');
        $statement->bind_param('ii', $eventId, $input['id']);
        $statement->execute();
        $fragment = $statement->get_result()->fetch_assoc();
        if (!$fragment) {
            $db->rollback();
            $inTransaction = false;
            respond(404, ['error' => 'Gruppo di frammenti non trovato']);
        }
        $groupId = (int) $fragment['id_gruppo'];
        $statement = $db->prepare('DELETE FROM gruppi_oggetti_membri WHERE id_gruppo = ?');
        $statement->bind_param('i', $groupId);
        $statement->execute();
        $statement = $db->prepare('DELETE FROM gruppi_oggetti WHERE id_gruppo = ? AND id_evento = ?');
        $statement->bind_param('ii', $groupId, $eventId);
        $statement->execute();
        $db->commit();
        $inTransaction = false;
        respond(200, ['ok' => true]);
    }
    if ($action === 'update') {
        $statement = $db->prepare('UPDATE oggetto
            SET nomeoggetto = ?, descrizione = ?, domanda = ?, r1 = ?, r2 = ?, enigma = ?, soluzione = ?, premio = ?
            WHERE id_oggetto = ? AND id_evento = ?');
        $statement->bind_param(
            'ssssssssii',
            $nome, $descrizione, $input['domanda'], $input['r1'], $input['r2'],
            $input['enigma'], $input['soluzione'], $input['premio'], $input['id'], $eventId,
        );
        $statement->execute();
        $db->commit();
        $inTransaction = false;
        respond(200, ['ok' => true]);
    }
    if ($action === 'add_option') {
        $statement = $db->prepare("SELECT nome, tipo, minimo, massimo FROM campo_evento
            WHERE id_campo = ? AND id_evento = ? AND tipo IN ('N', 'O', 'A', 'L') FOR UPDATE");
        $statement->bind_param('ii', $input['id_campo'], $eventId);
        $statement->execute();
        $campo = $statement->get_result()->fetch_assoc();
        if (!$campo) {
            $db->rollback();
            $inTransaction = false;
            respond(404, ['error' => 'Campo non trovato per questo evento']);
        }
        if ((in_array($campo['tipo'], ['N', 'O', 'L'], true) && !array_key_exists('valore', $input))
            || ($campo['tipo'] === 'A' && array_key_exists('valore', $input))) {
            $db->rollback();
            $inTransaction = false;
            respond(400, ['error' => 'Valore non valido per il campo selezionato']);
        }
        $valore = $campo['tipo'] === 'A' ? 1 : $input['valore'];
        if (in_array($campo['tipo'], ['N', 'O'], true)
            && ($valore < (int) $campo['minimo'] || $valore > (int) $campo['massimo'])) {
            $db->rollback();
            $inTransaction = false;
            respond(409, ['error' => 'Il valore non rientra nei limiti del campo. Ricarica la pagina e riprova']);
        }
        $valoreEtichetta = null;
        if ($campo['tipo'] === 'L') {
            $statement = $db->prepare('SELECT etichetta FROM opzione_campo WHERE id_campo = ? AND id_opzione = ? FOR UPDATE');
            $statement->bind_param('ii', $input['id_campo'], $valore);
            $statement->execute();
            $listValue = $statement->get_result()->fetch_assoc();
            if (!$listValue) {
                $db->rollback();
                $inTransaction = false;
                respond(409, ['error' => 'Valore della lista non disponibile. Ricarica la pagina e riprova']);
            }
            $valoreEtichetta = $listValue['etichetta'];
        }
        $statement = $db->prepare('INSERT INTO opzione_oggetto (id_oggetto, id_campo, valore, testo_opzione)
            VALUES (?, ?, ?, ?)');
        $statement->bind_param('iiis', $input['id'], $input['id_campo'], $valore, $testo);
        $statement->execute();
        $optionId = $db->insert_id;
        $db->commit();
        $inTransaction = false;
        respond(201, ['opzione' => ['id' => $optionId, 'id_campo' => $input['id_campo'],
            'campo' => $campo['nome'], 'tipo' => $campo['tipo'], 'valore' => $valore,
            'valore_etichetta' => $valoreEtichetta, 'testo' => $testo]]);
    }
    if ($action === 'delete_option') {
        $statement = $db->prepare('DELETE FROM opzione_oggetto WHERE id_opzione = ? AND id_oggetto = ?');
        $statement->bind_param('ii', $input['id_opzione'], $input['id']);
        $statement->execute();
        if ($statement->affected_rows !== 1) {
            $db->rollback();
            $inTransaction = false;
            respond(404, ['error' => 'Opzione non trovata']);
        }
        $db->commit();
        $inTransaction = false;
        respond(200, ['ok' => true]);
    }
    if ($action === 'delete') {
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
