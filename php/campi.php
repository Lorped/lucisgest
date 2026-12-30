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
        $statement = $db->prepare('SELECT id_evento, nome, configurazione_bloccata FROM evento WHERE id_evento = ?');
        $statement->bind_param('i', $requestedId);
    } elseif ($user['ruolo'] === 'gestore') {
        $statement = $db->prepare('SELECT id_evento, nome, configurazione_bloccata FROM evento WHERE id_gestore = ?');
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
        $statement = $db->prepare('SELECT c.id_campo, c.nome, c.tipo, c.minimo, c.massimo,
            o.id_opzione, o.etichetta, (SELECT COUNT(*) FROM valore_scheda v
                WHERE v.id_campo = o.id_campo AND v.id_opzione = o.id_opzione) AS utilizzi,
            (SELECT COUNT(*) FROM opzione_oggetto oo
                WHERE oo.id_campo = o.id_campo AND oo.valore = o.id_opzione) AS utilizzi_oggetti FROM campo_evento c
            LEFT JOIN opzione_campo o ON o.id_campo = c.id_campo
            WHERE c.id_evento = ? ORDER BY c.posizione, c.id_campo, o.posizione, o.id_opzione');
        $statement->bind_param('i', $eventId);
        $statement->execute();
        $campi = [];
        foreach ($statement->get_result() as $row) {
            $id = (int) $row['id_campo'];
            if (!isset($campi[$id])) {
                $campi[$id] = ['id' => $id, 'nome' => $row['nome'], 'tipo' => $row['tipo'],
                    'minimo' => $row['minimo'], 'massimo' => $row['massimo'], 'opzioni' => [],
                    'dettaglio_opzioni' => []];
            }
            if ($row['id_opzione'] !== null) {
                $campi[$id]['opzioni'][] = $row['etichetta'];
                $campi[$id]['dettaglio_opzioni'][] = ['id' => (int) $row['id_opzione'],
                    'etichetta' => $row['etichetta'], 'utilizzi' => (int) $row['utilizzi'],
                    'utilizzi_oggetti' => (int) $row['utilizzi_oggetti']];
            }
        }
        respond(200, ['evento' => $evento['nome'], 'bloccato' => (bool) $evento['configurazione_bloccata'],
            'campi' => array_values($campi)]);
    }

    $action = $input['action'] ?? 'create';
    if (!in_array($action, ['create', 'update', 'delete'], true)) {
        respond(400, ['error' => 'Operazione non valida']);
    }
    if ($action !== 'create' && (!isset($input['id']) || !is_int($input['id']) || $input['id'] < 1)) {
        respond(400, ['error' => 'Campo non valido']);
    }
    $nome = '';
    $tipo = '';
    $minimo = null;
    $massimo = null;
    $opzioni = [];
    if ($action !== 'delete') {
        if (!isset($input['nome']) || !is_string($input['nome'])) {
            respond(400, ['error' => 'Nome del campo non valido']);
        }
        $nome = trim($input['nome']);
        if (!preg_match('/^.{1,100}$/usD', $nome)) respond(400, ['error' => 'Nome del campo non valido']);
    }
    if ($action === 'create') {
        if (!isset($input['tipo']) || !is_string($input['tipo'])
            || !in_array($input['tipo'], ['N', 'O', 'L', 'A'], true)) {
            respond(400, ['error' => 'Tipo del campo non valido']);
        }
        $tipo = $input['tipo'];
    }

    $db->begin_transaction();
    $inTransaction = true;
    if ($isAdmin) {
        $statement = $db->prepare('SELECT configurazione_bloccata FROM evento WHERE id_evento = ? FOR UPDATE');
        $statement->bind_param('i', $eventId);
    } else {
        $statement = $db->prepare('SELECT configurazione_bloccata FROM evento WHERE id_evento = ? AND id_gestore = ? FOR UPDATE');
        $statement->bind_param('ii', $eventId, $_SESSION['user_id']);
    }
    $statement->execute();
    $lockedEvent = $statement->get_result()->fetch_assoc();
    if (!$lockedEvent || ($action === 'create' && (int) $lockedEvent['configurazione_bloccata'] !== 0)) {
        $db->rollback();
        $inTransaction = false;
        respond(409, ['error' => 'Configurazione dei campi bloccata o evento non disponibile']);
    }
    $campo = null;
    if ($action !== 'create') {
        $statement = $db->prepare('SELECT tipo, minimo, massimo FROM campo_evento WHERE id_campo = ? AND id_evento = ? FOR UPDATE');
        $statement->bind_param('ii', $input['id'], $eventId);
        $statement->execute();
        $campo = $statement->get_result()->fetch_assoc();
        if (!$campo) {
            $db->rollback();
            $inTransaction = false;
            respond(404, ['error' => 'Campo non trovato']);
        }
        $tipo = $campo['tipo'];
    }
    if ($action !== 'delete' && $tipo === 'N') {
        $minimo = $input['minimo'] ?? null;
        $massimo = $input['massimo'] ?? null;
        if (!is_string($minimo) || !is_string($massimo)
            || !preg_match('/^[0-9]+$/D', $minimo)
            || !preg_match('/^[0-9]+$/D', $massimo)
            || $massimo > 2147483647 || (int) $minimo >= (int) $massimo) {
            $db->rollback();
            $inTransaction = false;
            respond(400, ['error' => 'Indica limiti interi da 0 a 2147483647, con minimo inferiore al massimo']);
        }
    } elseif ($action !== 'delete' && $tipo === 'O') {
        $minimo = $input['minimo'] ?? null;
        $massimo = $input['massimo'] ?? null;
        if ($minimo !== '0' || !is_string($massimo)
            || !preg_match('/^[0-9]+$/D', $massimo)
            || $massimo < 1 || $massimo > 2147483647) {
            $db->rollback();
            $inTransaction = false;
            respond(400, ['error' => 'Indica un valore massimo intero da 1 a 2147483647; il minimo è sempre 0']);
        }
    } elseif ($action === 'create' && $tipo === 'L') {
        if (!isset($input['opzioni']) || !is_array($input['opzioni']) || !array_is_list($input['opzioni'])
            || count($input['opzioni']) === 0) {
            $db->rollback();
            $inTransaction = false;
            respond(400, ['error' => 'Inserisci almeno un valore per la lista']);
        }
        foreach ($input['opzioni'] as $opzione) {
            if (!is_string($opzione) || !preg_match('/^.{1,150}$/usD', trim($opzione))) {
                $db->rollback();
                $inTransaction = false;
                respond(400, ['error' => 'Ogni valore della lista deve contenere da 1 a 150 caratteri']);
            }
            $opzioni[] = trim($opzione);
        }
    }

    if ($action === 'delete') {
        $statement = $db->prepare('SELECT id_opzione FROM opzione_oggetto WHERE id_campo = ? LIMIT 1 FOR UPDATE');
        $statement->bind_param('i', $input['id']);
        $statement->execute();
        if ($statement->get_result()->fetch_assoc()) {
            $db->rollback();
            $inTransaction = false;
            respond(409, ['error' => 'Elimina prima le opzioni degli oggetti associate a questo campo']);
        }
        $statement = $db->prepare('DELETE FROM valore_scheda WHERE id_campo = ? AND id_evento = ?');
        $statement->bind_param('ii', $input['id'], $eventId);
        $statement->execute();
        $statement = $db->prepare('DELETE FROM opzione_campo WHERE id_campo = ?');
        $statement->bind_param('i', $input['id']);
        $statement->execute();
        $statement = $db->prepare('DELETE FROM campo_evento WHERE id_campo = ? AND id_evento = ?');
        $statement->bind_param('ii', $input['id'], $eventId);
        $statement->execute();
        $db->commit();
        $inTransaction = false;
        respond(200, ['ok' => true]);
    }

    if ($action === 'update') {
        if ($tipo === 'L' && array_key_exists('opzioni', $input)) {
            if (!is_array($input['opzioni']) || !array_is_list($input['opzioni']) || count($input['opzioni']) === 0
                || !isset($input['opzioni_originali']) || !is_array($input['opzioni_originali'])
                || !array_is_list($input['opzioni_originali'])) {
                $db->rollback();
                $inTransaction = false;
                respond(400, ['error' => 'Inserisci almeno un valore valido per la lista']);
            }

            $statement = $db->prepare('SELECT id_opzione, etichetta FROM opzione_campo WHERE id_campo = ? ORDER BY posizione, id_opzione FOR UPDATE');
            $statement->bind_param('i', $input['id']);
            $statement->execute();
            $current = [];
            $byId = [];
            $maxId = 0;
            foreach ($statement->get_result() as $row) {
                $option = ['id' => (int) $row['id_opzione'], 'etichetta' => $row['etichetta']];
                $current[] = $option;
                $byId[$option['id']] = $option['etichetta'];
                $maxId = max($maxId, $option['id']);
            }
            $original = [];
            foreach ($input['opzioni_originali'] as $option) {
                if (!is_array($option) || !isset($option['id'], $option['etichetta'])
                    || !is_int($option['id']) || !is_string($option['etichetta'])) {
                    $db->rollback();
                    $inTransaction = false;
                    respond(400, ['error' => 'Dati originali della lista non validi']);
                }
                $original[] = ['id' => $option['id'], 'etichetta' => $option['etichetta']];
            }
            if ($original !== $current) {
                $db->rollback();
                $inTransaction = false;
                respond(409, ['error' => 'La lista è stata modificata. Ricarica i campi e riprova']);
            }

            $updated = [];
            $kept = [];
            foreach ($input['opzioni'] as $option) {
                if (!is_array($option) || !array_key_exists('id', $option)
                    || ($option['id'] !== null && (!is_int($option['id']) || !array_key_exists($option['id'], $byId)
                        || isset($kept[$option['id']])))
                    || !isset($option['etichetta']) || !is_string($option['etichetta'])
                    || !preg_match('/^.{1,150}$/usD', trim($option['etichetta']))) {
                    $db->rollback();
                    $inTransaction = false;
                    respond(400, ['error' => 'Valore della lista non valido']);
                }
                if ($option['id'] !== null) $kept[$option['id']] = true;
                $updated[] = ['id' => $option['id'], 'etichetta' => trim($option['etichetta'])];
            }

            $statement = $db->prepare('SELECT id_opzione FROM valore_scheda WHERE id_campo = ? AND id_evento = ? AND id_opzione IS NOT NULL FOR UPDATE');
            $statement->bind_param('ii', $input['id'], $eventId);
            $statement->execute();
            $usage = [];
            foreach ($statement->get_result() as $row) {
                $optionId = (int) $row['id_opzione'];
                $usage[$optionId] = ($usage[$optionId] ?? 0) + 1;
            }
            $statement = $db->prepare('SELECT valore FROM opzione_oggetto WHERE id_campo = ? FOR UPDATE');
            $statement->bind_param('i', $input['id']);
            $statement->execute();
            $objectUsage = [];
            foreach ($statement->get_result() as $row) $objectUsage[(int) $row['valore']] = true;
            foreach ($current as $option) {
                if (!isset($kept[$option['id']]) && isset($usage[$option['id']])) {
                    $db->rollback();
                    $inTransaction = false;
                    respond(409, ['error' => 'Impossibile eliminare il valore "' . $option['etichetta'] . '": è utilizzato nelle schede']);
                }
                if (!isset($kept[$option['id']]) && isset($objectUsage[$option['id']])) {
                    $db->rollback();
                    $inTransaction = false;
                    respond(409, ['error' => 'Impossibile eliminare il valore "' . $option['etichetta'] . '": è utilizzato negli oggetti']);
                }
            }
            $affected = 0;
            foreach ($updated as $option) {
                if ($option['id'] !== null && $option['etichetta'] !== $byId[$option['id']]) {
                    $affected += $usage[$option['id']] ?? 0;
                }
            }
            $token = base64_encode(json_encode([$current, $updated, $affected], JSON_THROW_ON_ERROR));
            if ($affected > 0 && ($input['conferma_opzioni'] ?? null) !== $token) {
                $db->rollback();
                $inTransaction = false;
                respond(409, ['code' => 'CONFERMA_OPZIONI', 'error' => 'Conferma richiesta',
                    'conferma_opzioni' => $token, 'schede' => $affected]);
            }

            $delete = $db->prepare('DELETE FROM opzione_campo WHERE id_campo = ? AND id_opzione = ?');
            foreach ($current as $option) {
                if (!isset($kept[$option['id']])) {
                    $delete->bind_param('ii', $input['id'], $option['id']);
                    $delete->execute();
                }
            }
            $temporary = $db->prepare('UPDATE opzione_campo SET etichetta = ? WHERE id_campo = ? AND id_opzione = ?');
            foreach ($updated as $option) {
                if ($option['id'] !== null && $option['etichetta'] !== $byId[$option['id']]) {
                    $label = '__lucis_tmp_' . bin2hex(random_bytes(16));
                    $temporary->bind_param('sii', $label, $input['id'], $option['id']);
                    $temporary->execute();
                }
            }
            $updateOption = $db->prepare('UPDATE opzione_campo SET etichetta = ?, posizione = ? WHERE id_campo = ? AND id_opzione = ?');
            $insertOption = $db->prepare('INSERT INTO opzione_campo (id_campo, id_opzione, etichetta, posizione) VALUES (?, ?, ?, ?)');
            foreach ($updated as $position => $option) {
                if ($option['id'] !== null) {
                    $updateOption->bind_param('siii', $option['etichetta'], $position, $input['id'], $option['id']);
                    $updateOption->execute();
                } else {
                    if ($maxId >= 4294967295) {
                        $db->rollback();
                        $inTransaction = false;
                        respond(409, ['error' => 'Impossibile aggiungere altri valori a questa lista']);
                    }
                    $maxId++;
                    $insertOption->bind_param('iisi', $input['id'], $maxId, $option['etichetta'], $position);
                    $insertOption->execute();
                }
            }
        }
        $limitsChanged = in_array($tipo, ['N', 'O'], true)
            && ((int) $minimo !== (int) $campo['minimo'] || (int) $massimo !== (int) $campo['massimo']);
        if ($limitsChanged) {
            $statement = $db->prepare('SELECT id_opzione FROM opzione_oggetto
                WHERE id_campo = ? AND (valore < ? OR valore > ?) LIMIT 1 FOR UPDATE');
            $statement->bind_param('iss', $input['id'], $minimo, $massimo);
            $statement->execute();
            if ($statement->get_result()->fetch_assoc()) {
                $db->rollback();
                $inTransaction = false;
                respond(409, ['error' => 'I nuovi limiti escludono valori utilizzati nelle opzioni degli oggetti']);
            }
            $statement = $db->prepare('SELECT id_scheda FROM scheda WHERE id_evento = ? FOR UPDATE');
            $statement->bind_param('i', $eventId);
            $statement->execute();
            $sheets = $statement->get_result()->num_rows;
            $statement = $db->prepare('SELECT valore_numerico FROM valore_scheda WHERE id_campo = ? AND id_evento = ? FOR UPDATE');
            $statement->bind_param('ii', $input['id'], $eventId);
            $statement->execute();
            $outOfRange = 0;
            foreach ($statement->get_result() as $row) {
                if ($row['valore_numerico'] < (int) $minimo || $row['valore_numerico'] > (int) $massimo) {
                    $outOfRange++;
                }
            }
            $confirmation = [
                'minimo' => (int) $campo['minimo'], 'massimo' => (int) $campo['massimo'],
                'nuovo_minimo' => (int) $minimo, 'nuovo_massimo' => (int) $massimo,
                'schede' => $sheets, 'fuori' => $outOfRange,
            ];
            $provided = $input['conferma'] ?? null;
            $confirmed = is_array($provided)
                && ($provided['minimo'] ?? null) === $confirmation['minimo']
                && ($provided['massimo'] ?? null) === $confirmation['massimo']
                && ($provided['nuovo_minimo'] ?? null) === $confirmation['nuovo_minimo']
                && ($provided['nuovo_massimo'] ?? null) === $confirmation['nuovo_massimo']
                && ($provided['schede'] ?? null) === $confirmation['schede']
                && ($provided['fuori'] ?? null) === $confirmation['fuori'];
            if ($sheets > 0 && !$confirmed) {
                $db->rollback();
                $inTransaction = false;
                respond(409, ['code' => 'CONFERMA_LIMITI', 'error' => 'Conferma richiesta', 'conferma' => $confirmation]);
            }
            if ($outOfRange > 0) {
                $statement = $db->prepare('UPDATE valore_scheda SET valore_numerico = CASE
                    WHEN valore_numerico < ? THEN ? WHEN valore_numerico > ? THEN ? ELSE valore_numerico END
                    WHERE id_campo = ? AND id_evento = ?');
                $statement->bind_param('ssssii', $minimo, $minimo, $massimo, $massimo, $input['id'], $eventId);
                $statement->execute();
            }
        }
        $statement = $db->prepare('UPDATE campo_evento SET nome = ?, minimo = ?, massimo = ? WHERE id_campo = ? AND id_evento = ?');
        $statement->bind_param('sssii', $nome, $minimo, $massimo, $input['id'], $eventId);
        $statement->execute();
        $db->commit();
        $inTransaction = false;
        respond(200, ['ok' => true]);
    }
    $statement = $db->prepare('INSERT INTO campo_evento (id_evento, nome, tipo, minimo, massimo, posizione)
        SELECT ?, ?, ?, ?, ?, COALESCE(MAX(posizione) + 1, 0) FROM campo_evento WHERE id_evento = ?');
    $statement->bind_param('issssi', $eventId, $nome, $tipo, $minimo, $massimo, $eventId);
    $statement->execute();
    $fieldId = $db->insert_id;
    if ($tipo === 'L') {
        $statement = $db->prepare('INSERT INTO opzione_campo (id_campo, id_opzione, etichetta, posizione) VALUES (?, ?, ?, ?)');
        foreach ($opzioni as $index => $opzione) {
            $optionId = $index + 1;
            $statement->bind_param('iisi', $fieldId, $optionId, $opzione, $index);
            $statement->execute();
        }
    }
    $db->commit();
    $inTransaction = false;
    respond(201, ['id' => $fieldId]);
} catch (mysqli_sql_exception $error) {
    if ($inTransaction) $db->rollback();
    if ($error->getCode() === 1062) respond(409, ['error' => 'Nome del campo o valore della lista già utilizzato']);
    error_log('Lucisgest campi database error: ' . $error->getMessage());
    respond(503, ['error' => 'Servizio non disponibile']);
}
