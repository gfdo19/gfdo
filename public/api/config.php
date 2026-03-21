<?php
/**
 * Hostinger MySQL Database Configuration
 * ===========================================
 * এই ফাইলটি Hostinger-এ আপলোড করুন: public_html/api/config.php
 * নিচের তথ্যগুলো আপনার Hostinger hPanel থেকে পাবেন
 */

// CORS Headers
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Samiti-Code, X-Api-Token');
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// ========= ডাটাবেস তথ্য (Hostinger hPanel থেকে নিন) =========
define('DB_HOST', 'localhost');
define('DB_NAME', 'your_database_name');    // পরিবর্তন করুন
define('DB_USER', 'your_database_user');    // পরিবর্তন করুন
define('DB_PASS', 'your_database_password'); // পরিবর্তন করুন
define('DB_CHARSET', 'utf8mb4');

// ========= সিকিউরিটি =========
define('API_SECRET_TOKEN', 'CHANGE_THIS_TO_A_RANDOM_STRING'); // পরিবর্তন করুন

// ========= পুশ নোটিফিকেশন VAPID কী =========
// এই কীগুলো অ্যাপের সাথে মিলতে হবে (pushNotification.ts এ একই PUBLIC KEY আছে)
define('VAPID_PUBLIC_KEY', 'BOpeIsLFNyUkjTZ-rXnmz6hAuQMefqhxPSSVl5JEVPU4zxj6ss2fKJjA9HMCIbRo3sLWT0Ma1kaXw5ZMxBpe1Us');
define('VAPID_PRIVATE_KEY', 'mXMV7z8sMecLDDGqXAFjKd_aqzvrvOu2tzMbndWTIaI');
define('VAPID_SUBJECT', 'mailto:admin@yoursite.com'); // আপনার ইমেইল দিন

// ========= ডাটাবেস কানেকশন =========
function getDB() {
    static $pdo = null;
    if ($pdo === null) {
        try {
            $dsn = "mysql:host=" . DB_HOST . ";dbname=" . DB_NAME . ";charset=" . DB_CHARSET;
            $pdo = new PDO($dsn, DB_USER, DB_PASS, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]);
        } catch (PDOException $e) {
            http_response_code(500);
            echo json_encode(['error' => 'ডাটাবেস সংযোগ ব্যর্থ: ' . $e->getMessage()]);
            exit;
        }
    }
    return $pdo;
}

// ========= সিকিউরিটি চেক =========
function validateRequest() {
    $token = $_SERVER['HTTP_X_API_TOKEN'] ?? '';
    if ($token !== API_SECRET_TOKEN) {
        http_response_code(403);
        echo json_encode(['error' => 'অননুমোদিত অ্যাক্সেস']);
        exit;
    }
}

// ========= হেল্পার =========
// অটো-সিঙ্ক কিউ — রেসপন্স পাঠানোর পরে ব্যাকগ্রাউন্ডে চলবে
$GLOBALS['_auto_sync_tables'] = [];

function queueAutoSync($table) {
    if (!in_array($table, $GLOBALS['_auto_sync_tables'])) {
        $GLOBALS['_auto_sync_tables'][] = $table;
    }
}

function jsonResponse($data, $code = 200) {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    
    // রেসপন্স ফ্লাশ করে অটো-সিঙ্ক ব্যাকগ্রাউন্ডে চালাও
    if (!empty($GLOBALS['_auto_sync_tables']) && function_exists('triggerAutoSync')) {
        if (function_exists('fastcgi_finish_request')) {
            fastcgi_finish_request();
        } else {
            if (ob_get_level()) ob_end_flush();
            flush();
        }
        $pdo = getDB();
        foreach ($GLOBALS['_auto_sync_tables'] as $table) {
            triggerAutoSync($pdo, $table);
        }
    }
    exit;
}

function getInput() {
    $raw = file_get_contents('php://input');
    return json_decode($raw, true) ?? [];
}

function generateId() {
    return bin2hex(random_bytes(8));
}
