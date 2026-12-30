<?php
use BaconQrCode\Common\ErrorCorrectionLevel;
use BaconQrCode\Renderer\Image\SvgImageBackEnd;
use BaconQrCode\Renderer\ImageRenderer;
use BaconQrCode\Renderer\RendererStyle\RendererStyle;
use BaconQrCode\Writer;

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
	header('Allow: POST');
	http_response_code(405);
	exit('Metodo non consentito.');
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
	http_response_code(401);
	exit('Autenticazione richiesta.');
}

$dati = $_POST['righe'] ?? null;
$righe = is_string($dati) ? json_decode($dati, true) : null;
if (!is_array($righe) || !array_is_list($righe) || count($righe) === 0) {
	http_response_code(400);
	exit('Selezione degli oggetti non valida.');
}
$ids = [];
foreach ($righe as $riga) {
	if (!is_array($riga) || !isset($riga['id_oggetto'], $riga['quantita'])
		|| !is_int($riga['id_oggetto']) || $riga['id_oggetto'] < 1 || $riga['id_oggetto'] > 2147483647
		|| !is_int($riga['quantita']) || $riga['quantita'] < 1 || $riga['quantita'] > 10
		|| isset($ids[$riga['id_oggetto']])) {
		http_response_code(400);
		exit('Selezione o quantità non valida.');
	}
	$ids[$riga['id_oggetto']] = true;
}

$inTransaction = false;
try {
	require_once __DIR__ . '/vendor/autoload.php';
	mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
	require_once __DIR__ . '/db2.inc.php';

	$db->begin_transaction();
	$inTransaction = true;
	$statement = $db->prepare('SELECT ruolo FROM utente WHERE id_utente = ? FOR UPDATE');
	$statement->bind_param('i', $_SESSION['user_id']);
	$statement->execute();
	$user = $statement->get_result()->fetch_assoc();
	if (!$user) {
		$db->rollback();
		http_response_code(401);
		exit('Autenticazione richiesta.');
	}
	if ($user['ruolo'] === 'amministratore') {
		$requestedId = $_POST['id_evento'] ?? null;
		if (!is_string($requestedId) || !preg_match('/^[0-9]{1,10}$/D', $requestedId)
			|| (int) $requestedId < 1 || (int) $requestedId > 2147483647) {
			$db->rollback();
			http_response_code(400);
			exit('Seleziona un evento valido.');
		}
		$requestedId = (int) $requestedId;
		$statement = $db->prepare('SELECT id_evento FROM evento WHERE id_evento = ? FOR UPDATE');
		$statement->bind_param('i', $requestedId);
	} elseif ($user['ruolo'] === 'gestore') {
		$statement = $db->prepare('SELECT id_evento FROM evento WHERE id_gestore = ? FOR UPDATE');
		$statement->bind_param('i', $_SESSION['user_id']);
	} else {
		$db->rollback();
		http_response_code(403);
		exit('Operazione non autorizzata.');
	}
	$statement->execute();
	$evento = $statement->get_result()->fetch_assoc();
	if (!$evento) {
		$db->rollback();
		http_response_code(403);
		exit('Evento non disponibile.');
	}
	$eventId = (int) $evento['id_evento'];

	$writer = new Writer(new ImageRenderer(
		new RendererStyle(90, 1),
		new SvgImageBackEnd()
	));
	$statement = $db->prepare('SELECT barcode FROM oggetto WHERE id_oggetto = ? AND id_evento = ? FOR UPDATE');
	$oggetti = [];
	foreach ($righe as $riga) {
		$id = $riga['id_oggetto'];
		$statement->bind_param('ii', $id, $eventId);
		$statement->execute();
		$oggetto = $statement->get_result()->fetch_assoc();
		if (!$oggetto) {
			$db->rollback();
			$inTransaction = false;
			http_response_code(409);
			exit('Uno o più oggetti selezionati non sono disponibili per questo evento.');
		}
		$svg = $writer->writeString((string) $oggetto['barcode'], 'ISO-8859-1', ErrorCorrectionLevel::Q());
		$riga['qr'] = 'data:image/svg+xml;base64,' . base64_encode($svg);
		$oggetti[] = $riga;
	}
	$db->commit();
	$inTransaction = false;
} catch (Throwable $error) {
	if ($inTransaction) $db->rollback();
	error_log('Lucisgest stampa oggetti: ' . $error->getMessage());
	http_response_code(500);
	exit('Impossibile generare i cartellini. Riprova più tardi.');
}
header('Cache-Control: no-store');
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
	<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
	<title>LUCISgest</title>
	<style>
		body {
			font-family: arial, sans-serif;
		}
		img {
			border: 0px;
			margin: 0px;
		}
		.list-align {
			text-align: justify;
			width: 100%;
			position: relative;
			margin: 0;
		}
		.list {
    		width: 320px;
    		display: inline-block;
    		line-height: 1;
    		position: relative;
		}
		.bg-image {
    		width: 100%;
    		height: 100%;
		}
		.list-inner {
			padding-left: 20px;
			padding-bottom: 65px;
			position: absolute;
			top: 0;
			left: 0;
			width: 100%;
			height: 100%;
		}
	</style>

</head>
<body>
	<div class="list-align" style="display: block;" >

<?php
		foreach ($oggetti as $res) {
			$quantita = (int) $res['quantita'];
			$id = (int) $res['id_oggetto'];
			$src = '/assets/cart_M.jpg';
			$qr = $res['qr'];

		for ($i = 0; $i < $quantita; $i++) {

?>

			<div class="list" style="border: 1px solid #000;">

				<img src='<?=$src?>' class="bg-image" id="pg1">

				<div class="list-inner" style="padding-top: 10px;">
				<span style="font-size: 6pt; margin-left: 70px;">Cartellino <?=$id?> </span><br> <img src='<?=$qr?>' alt="QR dell'oggetto <?=$id?>" style="margin-left: 50px;padding-top: 2px;">

				</div>
			</div>
<?php

		}
	}
?>

	</div>
</body>
