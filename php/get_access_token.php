<?php

if (!is_file(__DIR__ . '/vendor/autoload.php')) {
    throw new RuntimeException('Dipendenze Google API non disponibili');
}
require_once __DIR__ . '/vendor/autoload.php';

function get_access_token(string $jsonFilePath): string
{
    static $tokens = [];

    if (!is_file($jsonFilePath) || !is_readable($jsonFilePath)) {
        throw new RuntimeException('Credenziali FCM non disponibili');
    }
    $client = new Google_Client();
    $client->setAuthConfig($jsonFilePath);
    $client->addScope(Google_Service_FirebaseCloudMessaging::CLOUD_PLATFORM);

    if (isset($tokens[$jsonFilePath])) {
        $client->setAccessToken($tokens[$jsonFilePath]);
    }
    if (!isset($tokens[$jsonFilePath]) || $client->isAccessTokenExpired()) {
        $token = $client->fetchAccessTokenWithAssertion();
        if (!isset($token['access_token']) || !is_string($token['access_token']) || $token['access_token'] === '') {
            throw new RuntimeException('Impossibile ottenere il token di accesso FCM');
        }
        $tokens[$jsonFilePath] = $token;
    }

    return $tokens[$jsonFilePath]['access_token'];
}
