<?php

function pushmsg (array $data): bool {

	if (!extension_loaded('curl')) {
		throw new RuntimeException('Estensione cURL non disponibile');
	}
	$url = "https://fcm.googleapis.com/v1/projects/lucis-d3b3b/messages:send";

	require_once __DIR__ . '/get_access_token.php';
	$access_token = get_access_token(__DIR__ . "/lucis-d3b3b-firebase-adminsdk-fbsvc-190dfcaf06.json");
    
    $options = array(
        CURLOPT_URL => $url,
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => array(
            "Authorization: Bearer " . $access_token,
            "Content-Type: application/json",
        ),
        CURLOPT_POSTFIELDS => json_encode($data, JSON_THROW_ON_ERROR),
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 15,
    );
    $curl = curl_init();
    curl_setopt_array($curl, $options);
    curl_setopt($curl, CURLOPT_RETURNTRANSFER, true);
    $response = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    $error = curl_errno($curl);
    curl_close($curl);
    if ($response === false || $status < 200 || $status >= 300) {
        error_log("Invio notifica FCM fallito (HTTP $status, cURL $error)");
        return false;
    }
    return true;

}


function user2master ( int $id_scheda, string $testo, mysqli $db ) {

	$statement = $db->prepare('SELECT nome_personaggio, push_token, id_evento FROM scheda WHERE id_scheda = ?');
	$statement->bind_param('i', $id_scheda);
	$statement->execute();
	$res = $statement->get_result()->fetch_assoc();
	if (!$res) {
		error_log('Impossibile inviare la notifica: scheda non trovata');
		return;
	}
	$id_evento=$res['id_evento'];
	$nomepg=$res['nome_personaggio'];
	$push_token=$res['push_token'];

	if ($push_token != "" ) {

		$statementEvento = $db->prepare('SELECT nome FROM evento WHERE id_evento = ?');
		$statementEvento->bind_param('i', $id_evento);
		$statementEvento->execute();
		$resEvento = $statementEvento->get_result()->fetch_assoc();
		if (!$resEvento) {
			error_log('Impossibile inviare la notifica: evento non trovato');
			return;
		}
		$nomeEvento=$resEvento['nome'];


		$data = [
			'message' => [
				"notification"=> [
					"title" => $nomeEvento,
					"body" => $nomepg." ".$testo,

					// 'sound' => 'default',
					// 'notification_priority' => '2'
				],
				"android" => [
					"notification" => [
						"channel_id" => "PushPluginChannel"
					]
				],
				'token' => $push_token,
				//'topic' => 'master'
			]
		];

		pushmsg ($data);
	}


	
}


function master2user ( int $idutente , string $testo , mysqli $db, ?int $expectedEventId = null): bool {

	$statement = $db->prepare('SELECT push_token, id_evento FROM scheda WHERE id_scheda = ?');
	$statement->bind_param('i', $idutente);
	$statement->execute();
	$res = $statement->get_result()->fetch_assoc();
	if (!$res) {
		error_log('Impossibile inviare la notifica: scheda non trovata');
		return false;
	}
	if ($expectedEventId !== null && (int) $res['id_evento'] !== $expectedEventId) {
		error_log('Impossibile inviare la notifica: scheda non appartenente all’evento');
		return false;
	}

	// L'assenza del token indica che il destinatario non ha registrato le notifiche.
	if ($res['push_token'] === null || $res['push_token'] === '') return true;
	if (!is_string($res['push_token']) || !preg_match('/^[A-Za-z0-9_:\-]{1,512}$/D', $res['push_token'])) {
		error_log('Impossibile inviare la notifica: token non valido');
		return false;
	}

	$token= $res['push_token'];
	$id_evento=$res['id_evento'];
	$statementEvento = $db->prepare('SELECT nome FROM evento WHERE id_evento = ?');
	$statementEvento->bind_param('i', $id_evento);
	$statementEvento->execute();
	$resEvento = $statementEvento->get_result()->fetch_assoc();
	if (!$resEvento) {
		error_log('Impossibile inviare la notifica: evento non trovato');
		return false;
	}
	$nomeEvento=$resEvento['nome'];

	$data = [
		'message' => [
			"notification"=> [
				"title" => $nomeEvento,
				"body" => $testo,
	
				// 'sound' => 'default',
				// 'notification_priority' => '2'
			],
			"android" => [
				"notification" => [
					"channel_id" => "PushPluginChannel"
				]
			],
			'token' => $token,
			//'topic' => 'master'
		]
	];
	
	return pushmsg ($data);




}







?>
