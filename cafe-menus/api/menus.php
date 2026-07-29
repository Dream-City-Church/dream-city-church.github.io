<?php
/**
 * Phoenix Cafe Menu Board - storage endpoint.
 *
 * A same-origin, no-account, no-third-party persistence layer: the menu
 * data lives as a real file on this server (not in any browser's
 * localStorage, not in an anonymous cloud paste-bin). Every device that
 * opens the admin or a display talks to this ONE endpoint, so there is
 * exactly one source of truth no matter how many browsers, computers, or
 * screens are involved.
 *
 * GET             -> current menu data (public - displays need no token)
 * GET  ?claim=1   -> one-time reveal of the write token (see below)
 * POST/PUT (body) -> replace the menu data (requires the write token)
 *
 * Write auth: a random token is generated the first time this script
 * runs and stored in api/.data/token.txt, which is not web-accessible
 * (see api/.data/.htaccess). It is never committed to source control and
 * never baked into the app's files - only this server ever holds it.
 * The admin panel claims it once (GET ?claim=1, which only works before
 * anyone has claimed it) and from then on sends it back as
 * "Authorization: Bearer <token>" on every save.
 */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function send($code, $data) {
    http_response_code($code);
    echo json_encode($data);
    exit;
}

// ---------- Paths ----------

$dataDir    = __DIR__ . '/../data';
$privateDir = __DIR__ . '/.data';
$storeFile  = $dataDir . '/store.json';       // the real, live menu data
$seedFile   = $dataDir . '/menus.json';       // bundled starter sample
$backupDir  = $dataDir . '/backups';
$tokenFile  = $privateDir . '/token.php';
$claimFile  = $privateDir . '/claimed.flag';
$lockFile   = $privateDir . '/store.lock';

foreach ([$privateDir, $backupDir] as $dir) {
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
}

// Belt-and-suspenders: keep the private folder unreadable over the web
// even if the .htaccess file is ever lost during a manual file upload.
$privateHtaccess = $privateDir . '/.htaccess';
if (!file_exists($privateHtaccess)) {
    @file_put_contents($privateHtaccess, "Require all denied\nDeny from all\n");
}

// ---------- Token setup (generated once, per server) ----------
//
// The token file is defended two ways: the .htaccess above blocks direct
// web access outright on Apache/LiteSpeed (what Siteground runs), and the
// file's own content is a PHP script that exit()s immediately - so even if
// .htaccess support were ever missing, a direct request executes the exit
// before anything can be output, rather than leaking the token as plain
// text. The real value lives inside a comment that only this script's own
// file-read-and-parse (not the PHP engine) ever looks at.

function getOrCreateToken($tokenFile) {
    if (file_exists($tokenFile)) {
        $contents = (string) file_get_contents($tokenFile);
        if (preg_match('/\/\*(.+?)\*\//s', $contents, $m)) {
            $t = trim($m[1]);
            if ($t !== '') return $t;
        }
    }
    $t = bin2hex(random_bytes(24));
    file_put_contents($tokenFile, "<?php exit; /*\n" . $t . "\n*/\n");
    @chmod($tokenFile, 0600);
    return $t;
}

$token = getOrCreateToken($tokenFile);

// One-time reveal so the admin can "claim" the token without anyone
// having to log into the server and read a file by hand. Works exactly
// once per server; after that, ?claim=1 is refused and the token can
// only move between browsers by copying it out of the admin's settings.
if (isset($_GET['claim'])) {
    if (file_exists($claimFile)) {
        send(403, ['error' => 'This server\'s token has already been claimed. Find it in the admin you set up first (Server Sync settings), or delete api/.data/claimed.flag on the server to allow claiming again.']);
    }
    file_put_contents($claimFile, gmdate('c'));
    send(200, ['token' => $token]);
}

// ---------- Auth guard for writes ----------

function requireToken($token) {
    $header = '';
    if (isset($_SERVER['HTTP_AUTHORIZATION'])) {
        $header = $_SERVER['HTTP_AUTHORIZATION'];
    } elseif (function_exists('apache_request_headers')) {
        // Some PHP/Apache setups (common on shared hosting) strip the
        // Authorization header from $_SERVER; apache_request_headers()
        // still has it.
        $headers = apache_request_headers();
        foreach ($headers as $k => $v) {
            if (strcasecmp($k, 'Authorization') === 0) { $header = $v; break; }
        }
    }
    $sent = '';
    if (preg_match('/Bearer\s+(.+)/i', $header, $m)) {
        $sent = trim($m[1]);
    }
    if ($sent === '' || !hash_equals($token, $sent)) {
        send(401, ['error' => 'Missing or incorrect write token.']);
    }
}

// ---------- Read ----------

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (file_exists($storeFile)) {
        $body = file_get_contents($storeFile);
    } elseif (file_exists($seedFile)) {
        $body = file_get_contents($seedFile);
    } else {
        $body = json_encode(['version' => 1, 'seed' => true, 'menus' => [], 'locations' => []]);
    }
    echo $body;
    exit;
}

// ---------- Write ----------

if ($_SERVER['REQUEST_METHOD'] === 'POST' || $_SERVER['REQUEST_METHOD'] === 'PUT') {
    requireToken($token);

    $raw = file_get_contents('php://input');
    $json = json_decode($raw, true);
    if (!is_array($json) || !isset($json['menus']) || !is_array($json['menus'])) {
        send(400, ['error' => 'Payload is not valid menu data (missing "menus" array).']);
    }
    // Anything saved through here is real data, never the shipped sample.
    $json['seed'] = false;

    $fp = fopen($lockFile, 'c');
    if ($fp === false || !flock($fp, LOCK_EX)) {
        send(500, ['error' => 'Could not lock the data file for writing.']);
    }

    try {
        // Snapshot whatever was there before overwriting it - a simple,
        // file-based safety net that plays the role git history used to.
        if (file_exists($storeFile)) {
            $stamp = gmdate('Y-m-d\THis\Z');
            @copy($storeFile, $backupDir . '/menus-' . $stamp . '.json');
            pruneBackups($backupDir, 200);
        }

        $tmpFile = $storeFile . '.tmp';
        if (file_put_contents($tmpFile, json_encode($json, JSON_PRETTY_PRINT)) === false) {
            send(500, ['error' => 'Could not write the data file.']);
        }
        if (!rename($tmpFile, $storeFile)) {
            send(500, ['error' => 'Could not finalize the data file write.']);
        }
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }

    send(200, ['ok' => true]);
}

function pruneBackups($dir, $keep) {
    $files = glob($dir . '/menus-*.json');
    if ($files === false || count($files) <= $keep) return;
    sort($files); // filenames are timestamp-sortable
    $excess = count($files) - $keep;
    for ($i = 0; $i < $excess; $i++) {
        @unlink($files[$i]);
    }
}

send(405, ['error' => 'Method not allowed.']);
