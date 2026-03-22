<?php
/**
 * Main API Endpoint
 * ==================
 * সমস্ত API কল এই ফাইলের মাধ্যমে হ্যান্ডেল হয়
 * Hostinger-এ আপলোড করুন: public_html/api/api.php
 */
require_once __DIR__ . '/config.php';

// Web Push লাইব্রেরি লোড (composer autoload)
if (file_exists(__DIR__ . '/vendor/autoload.php')) {
    require_once __DIR__ . '/vendor/autoload.php';
}

validateRequest();

$input = getInput();
$action = $input['action'] ?? '';

function mysqlTableExists($pdo, $tableName) {
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?");
    $stmt->execute([$tableName]);
    return (int)$stmt->fetchColumn() > 0;
}

function mysqlColumnExists($pdo, $tableName, $columnName) {
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?");
    $stmt->execute([$tableName, $columnName]);
    return (int)$stmt->fetchColumn() > 0;
}

function ensureSamitiRegistrySchema($pdo) {
    $pdo->exec("CREATE TABLE IF NOT EXISTS `samiti_registry` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `code` VARCHAR(50) UNIQUE NOT NULL,
        `name` VARCHAR(300) NOT NULL,
        `script_url` TEXT DEFAULT '',
        `auto_id` VARCHAR(20) DEFAULT '',
        `backend_type` VARCHAR(30) DEFAULT 'google_sheets',
        `mysql_api_url` TEXT DEFAULT '',
        `mysql_api_token` TEXT DEFAULT '',
        `dual_sync` TINYINT(1) DEFAULT 0,
        `file_storage` VARCHAR(30) DEFAULT 'google_drive',
        `license_key` VARCHAR(100) DEFAULT '',
        `license_type` VARCHAR(20) DEFAULT '',
        `license_expires_at` VARCHAR(30) DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`),
        INDEX `idx_code` (`code`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

    $requiredColumns = [
        'script_url' => "ALTER TABLE `samiti_registry` ADD COLUMN `script_url` TEXT DEFAULT '' AFTER `name`",
        'auto_id' => "ALTER TABLE `samiti_registry` ADD COLUMN `auto_id` VARCHAR(20) DEFAULT '' AFTER `script_url`",
        'backend_type' => "ALTER TABLE `samiti_registry` ADD COLUMN `backend_type` VARCHAR(30) DEFAULT 'google_sheets' AFTER `auto_id`",
        'mysql_api_url' => "ALTER TABLE `samiti_registry` ADD COLUMN `mysql_api_url` TEXT DEFAULT '' AFTER `backend_type`",
        'mysql_api_token' => "ALTER TABLE `samiti_registry` ADD COLUMN `mysql_api_token` TEXT DEFAULT '' AFTER `mysql_api_url`",
        'dual_sync' => "ALTER TABLE `samiti_registry` ADD COLUMN `dual_sync` TINYINT(1) DEFAULT 0 AFTER `mysql_api_token`",
        'file_storage' => "ALTER TABLE `samiti_registry` ADD COLUMN `file_storage` VARCHAR(30) DEFAULT 'google_drive' AFTER `dual_sync`",
        'license_key' => "ALTER TABLE `samiti_registry` ADD COLUMN `license_key` VARCHAR(100) DEFAULT '' AFTER `file_storage`",
        'license_type' => "ALTER TABLE `samiti_registry` ADD COLUMN `license_type` VARCHAR(20) DEFAULT '' AFTER `license_key`",
        'license_expires_at' => "ALTER TABLE `samiti_registry` ADD COLUMN `license_expires_at` VARCHAR(30) DEFAULT '' AFTER `license_type`",
        'created_at' => "ALTER TABLE `samiti_registry` ADD COLUMN `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP AFTER `license_expires_at`"
    ];

    foreach ($requiredColumns as $column => $sql) {
        if (!mysqlColumnExists($pdo, 'samiti_registry', $column)) {
            $pdo->exec($sql);
        }
    }
}

function ensureLicensesSchema($pdo) {
    $pdo->exec("CREATE TABLE IF NOT EXISTS `licenses` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `license_key` VARCHAR(100) UNIQUE NOT NULL,
        `samiti_code` VARCHAR(50) NOT NULL,
        `samiti_name` VARCHAR(200) DEFAULT '',
        `type` ENUM('30days','1year','lifetime') DEFAULT '30days',
        `status` ENUM('active','expired','revoked') DEFAULT 'active',
        `activated_at` VARCHAR(30) DEFAULT '',
        `expires_at` VARCHAR(30) DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`),
        INDEX `idx_license_key` (`license_key`),
        INDEX `idx_samiti_code` (`samiti_code`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

    $requiredColumns = [
        'samiti_name' => "ALTER TABLE `licenses` ADD COLUMN `samiti_name` VARCHAR(200) DEFAULT '' AFTER `samiti_code`",
        'type' => "ALTER TABLE `licenses` ADD COLUMN `type` ENUM('30days','1year','lifetime') DEFAULT '30days' AFTER `samiti_name`",
        'status' => "ALTER TABLE `licenses` ADD COLUMN `status` ENUM('active','expired','revoked') DEFAULT 'active' AFTER `type`",
        'activated_at' => "ALTER TABLE `licenses` ADD COLUMN `activated_at` VARCHAR(30) DEFAULT '' AFTER `status`",
        'expires_at' => "ALTER TABLE `licenses` ADD COLUMN `expires_at` VARCHAR(30) DEFAULT '' AFTER `activated_at`",
        'created_at' => "ALTER TABLE `licenses` ADD COLUMN `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP AFTER `expires_at`"
    ];

    foreach ($requiredColumns as $column => $sql) {
        if (!mysqlColumnExists($pdo, 'licenses', $column)) {
            $pdo->exec($sql);
        }
    }
}

function ensureSamitiRegistryRow($pdo, $code, $name = '') {
    ensureSamitiRegistrySchema($pdo);
    $stmt = $pdo->prepare("SELECT id FROM samiti_registry WHERE code = ? LIMIT 1");
    $stmt->execute([$code]);
    $existingId = $stmt->fetchColumn();

    if ($existingId) {
        return $existingId;
    }

    $id = bin2hex(random_bytes(16));
    $insert = $pdo->prepare("INSERT INTO samiti_registry (id, code, name, script_url, created_at) VALUES (?, ?, ?, '', NOW())");
    $insert->execute([$id, $code, $name ?: $code]);
    return $id;
}

// ===== অটো-সিঙ্ক হেল্পার =====
function triggerAutoSync($pdo, $changedTable = '') {
    try {
        $pdo->exec("CREATE TABLE IF NOT EXISTS sync_config (config_key VARCHAR(100) PRIMARY KEY, config_value TEXT)");
        $stmt = $pdo->query("SELECT config_key, config_value FROM sync_config WHERE config_key IN ('auto_sync_enabled', 'auto_sync_sheets_url')");
        $rows = $stmt->fetchAll();
        $config = [];
        foreach ($rows as $r) $config[$r['config_key']] = $r['config_value'];
        if (($config['auto_sync_enabled'] ?? '0') !== '1') return;
        $sheetsUrl = $config['auto_sync_sheets_url'] ?? '';
        if (!$sheetsUrl) return;

        $syncData = [];
        switch ($changedTable) {
            case 'members':
                $r = $pdo->query("SELECT * FROM members")->fetchAll();
                $syncData = ['action' => 'syncMembers', 'members' => array_map('formatMember', $r)];
                break;
            case 'groups_table':
                $r = $pdo->query("SELECT * FROM groups_table")->fetchAll();
                foreach ($r as &$g) { if (is_string($g['monthlyRates'])) $g['monthlyRates'] = json_decode($g['monthlyRates'], true) ?: []; }
                $syncData = ['action' => 'syncGroups', 'groups' => $r];
                break;
            case 'monthly_dues':
                $r = $pdo->query("SELECT * FROM monthly_dues")->fetchAll();
                $syncData = ['action' => 'syncMonthlyDues', 'dues' => $r];
                break;
            case 'annual_dues':
                $r = $pdo->query("SELECT * FROM annual_dues")->fetchAll();
                foreach ($r as &$d) { $ps = $pdo->prepare("SELECT * FROM annual_due_payments WHERE dueId = ?"); $ps->execute([$d['id']]); $d['payments'] = $ps->fetchAll(); }
                $syncData = ['action' => 'syncAnnualDues', 'dues' => $r];
                break;
            case 'special_dues':
                $r = $pdo->query("SELECT * FROM special_dues")->fetchAll();
                foreach ($r as &$d) { $ps = $pdo->prepare("SELECT * FROM special_due_payments WHERE dueId = ?"); $ps->execute([$d['id']]); $d['payments'] = $ps->fetchAll(); }
                $syncData = ['action' => 'syncSpecialDues', 'dues' => $r];
                break;
            case 'expenses':
                $r = $pdo->query("SELECT * FROM expenses")->fetchAll();
                $syncData = ['action' => 'syncExpenses', 'expenses' => $r];
                break;
            case 'investments':
                $r = $pdo->query("SELECT * FROM investments")->fetchAll();
                foreach ($r as &$inv) { $ps = $pdo->prepare("SELECT * FROM investment_payments WHERE investmentId = ?"); $ps->execute([$inv['id']]); $inv['payments'] = $ps->fetchAll(); }
                $syncData = ['action' => 'syncInvestments', 'investments' => $r];
                break;
            case 'payment_records':
                $r = $pdo->query("SELECT * FROM payment_records")->fetchAll();
                $syncData = ['action' => 'syncPaymentRecords', 'records' => $r];
                break;
            case 'payment_requests':
                $r = $pdo->query("SELECT * FROM payment_requests")->fetchAll();
                $syncData = ['action' => 'syncPaymentRequests', 'requests' => $r];
                break;
            case 'notifications':
                $r = $pdo->query("SELECT * FROM notifications")->fetchAll();
                $syncData = ['action' => 'syncNotifications', 'notifications' => $r];
                break;
            case 'withdrawals':
                $r = $pdo->query("SELECT * FROM withdrawals")->fetchAll();
                $syncData = ['action' => 'syncWithdrawals', 'withdrawals' => $r];
                break;
            case 'special_due_definitions':
                $r = $pdo->query("SELECT * FROM special_due_definitions")->fetchAll();
                $syncData = ['action' => 'syncSpecialDueDefinitions', 'definitions' => $r];
                break;
            case 'bank_transactions':
                $r = $pdo->query("SELECT * FROM bank_transactions")->fetchAll();
                $syncData = ['action' => 'syncBankTransactions', 'transactions' => $r];
                break;
            case 'banners':
                $r = $pdo->query("SELECT id, imageUrl, title, link, order_num as `order`, active, created_at as createdAt FROM banners ORDER BY order_num ASC")->fetchAll();
                foreach ($r as &$b) { $b['active'] = (bool)$b['active']; }
                $syncData = ['action' => 'syncBanners', 'banners' => $r];
                break;
            default: return;
        }
        if (empty($syncData)) return;

        $ch = curl_init($sheetsUrl);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($syncData),
            CURLOPT_HTTPHEADER => ['Content-Type: text/plain'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_SSL_VERIFYPEER => false,
        ]);
        curl_exec($ch);
        curl_close($ch);
    } catch (Exception $e) {
        error_log("Auto-sync error: " . $e->getMessage());
    }
}

// অ্যাকশন → টেবিল ম্যাপিং (অটো-সিঙ্ক)
$ACTION_TABLE_MAP = [
    'addMember' => 'members', 'updateMember' => 'members',
    'addMonthlyDue' => 'monthly_dues', 'updateMonthlyDue' => 'monthly_dues', 'bulkAddMonthlyDues' => 'monthly_dues',
    'addAnnualDue' => 'annual_dues', 'updateAnnualDue' => 'annual_dues', 'addAnnualDuePayment' => 'annual_dues',
    'addSpecialDue' => 'special_dues', 'updateSpecialDue' => 'special_dues', 'addSpecialDuePayment' => 'special_dues',
    'addSpecialDueDefinition' => 'special_due_definitions', 'deleteSpecialDueDefinition' => 'special_due_definitions',
    'addExpense' => 'expenses',
    'addInvestment' => 'investments', 'updateInvestment' => 'investments', 'addInvestmentPayment' => 'investments',
    'addGroup' => 'groups_table', 'updateGroup' => 'groups_table', 'deleteGroup' => 'groups_table',
    'sendNotification' => 'notifications', 'deleteNotification' => 'notifications',
    'addPaymentRecord' => 'payment_records', 'deletePaymentRecord' => 'payment_records',
    'reverseMonthlyDues' => 'monthly_dues', 'reverseAnnualDuePayment' => 'annual_dues', 'reverseSpecialDuePayment' => 'special_dues',
    'addBankTransaction' => 'bank_transactions', 'deleteBankTransaction' => 'bank_transactions', 'approveBankTransaction' => 'bank_transactions',
    'addPaymentRequest' => 'payment_requests', 'approvePaymentRequest' => 'payment_requests', 'rejectPaymentRequest' => 'payment_requests',
    'addWithdrawal' => 'withdrawals',
    'addBanner' => 'banners', 'updateBanner' => 'banners', 'deleteBanner' => 'banners',
];

// অটো-সিঙ্ক কিউ সেট (যদি write action হয়)
if (isset($ACTION_TABLE_MAP[$action])) {
    queueAutoSync($ACTION_TABLE_MAP[$action]);
}

try {
    $pdo = getDB();

    switch ($action) {
        // ===== PING =====
        case 'ping':
            jsonResponse(['result' => 'pong', 'server' => 'mysql']);
            break;

        // ===== LOGIN =====
        case 'login':
            $username = $input['username'] ?? '';
            $password = $input['password'] ?? '';
            $stmt = $pdo->prepare("SELECT * FROM members WHERE (username = ? OR phone = ? OR memberId = ?)");
            $stmt->execute([$username, $username, $username]);
            $member = $stmt->fetch();
            if ($member && $member['password'] === $password) {
                $member['group'] = $member['group_name'];
                $member['active'] = (bool)$member['active'];
                $member['shares'] = (int)$member['shares'];
                $member['nominee'] = [
                    'name' => $member['nominee_name'],
                    'phone' => $member['nominee_phone'],
                    'nidCard' => $member['nominee_nidCard'],
                    'relationship' => $member['nominee_relationship'],
                ];
                unset($member['nominee_name'], $member['nominee_phone'], $member['nominee_nidCard'], $member['nominee_relationship'], $member['group_name'], $member['created_at'], $member['updated_at']);
                jsonResponse(['result' => ['success' => true, 'member' => $member]]);
            } else {
                jsonResponse(['result' => ['success' => false, 'error' => 'ভুল ইউজারনেম বা পাসওয়ার্ড']]);
            }
            break;

        // ===== MEMBERS =====
        case 'getMembers':
            $stmt = $pdo->query("SELECT * FROM members ORDER BY serial DESC");
            $members = $stmt->fetchAll();
            $result = array_map('formatMember', $members);
            jsonResponse(['result' => $result]);
            break;

        case 'getMember':
            $stmt = $pdo->prepare("SELECT * FROM members WHERE id = ?");
            $stmt->execute([$input['id']]);
            $member = $stmt->fetch();
            jsonResponse(['result' => $member ? formatMember($member) : null]);
            break;

        case 'addMember':
            $m = $input['member'];
            $id = generateId();
            $stmt = $pdo->prepare("INSERT INTO members (id, memberId, name, phone, email, photo, nidCard, dateOfBirth, group_name, memberGroup, assignedAdmin, designation, shares, nominee_name, nominee_phone, nominee_nidCard, nominee_relationship, nomineeNidUrl, username, password, role, avatar, joinDate, active, memberStatus, agreementPaper, addFee, addFeeReceipt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
            $stmt->execute([
                $id, $m['memberId'] ?? '', $m['name'], $m['phone'] ?? '', $m['email'] ?? '',
                $m['photo'] ?? '', $m['nidCard'] ?? '', $m['dateOfBirth'] ?? '',
                $m['group'] ?? '', $m['memberGroup'] ?? '', $m['assignedAdmin'] ?? '',
                $m['designation'] ?? '', $m['shares'] ?? 1,
                $m['nominee']['name'] ?? '', $m['nominee']['phone'] ?? '',
                $m['nominee']['nidCard'] ?? '', $m['nominee']['relationship'] ?? '',
                $m['nomineeNidUrl'] ?? '',
                $m['username'], $m['password'], $m['role'] ?? 'member',
                $m['avatar'] ?? '', $m['joinDate'] ?? '',
                $m['active'] ?? 1, $m['memberStatus'] ?? 'active',
                $m['agreementPaper'] ?? '', $m['addFee'] ?? 0, $m['addFeeReceipt'] ?? ''
            ]);
            $m['id'] = $id;
            jsonResponse(['result' => $m]);
            break;

        case 'updateMember':
            $id = $input['id'];
            $m = $input['member'];
            $sets = [];
            $vals = [];
            $fieldMap = [
                'name' => 'name', 'phone' => 'phone', 'email' => 'email',
                'photo' => 'photo', 'nidCard' => 'nidCard', 'dateOfBirth' => 'dateOfBirth',
                'group' => 'group_name', 'memberGroup' => 'memberGroup',
                'assignedAdmin' => 'assignedAdmin', 'designation' => 'designation',
                'shares' => 'shares', 'username' => 'username', 'password' => 'password',
                'role' => 'role', 'avatar' => 'avatar', 'joinDate' => 'joinDate',
                'active' => 'active', 'memberStatus' => 'memberStatus',
                'agreementPaper' => 'agreementPaper', 'memberId' => 'memberId',
                'nomineeNidUrl' => 'nomineeNidUrl', 'addFee' => 'addFee',
                'addFeeReceipt' => 'addFeeReceipt',
            ];
            foreach ($m as $key => $val) {
                if ($key === 'nominee' && is_array($val)) {
                    foreach ($val as $nk => $nv) {
                        $sets[] = "nominee_{$nk} = ?";
                        $vals[] = $nv;
                    }
                } elseif (isset($fieldMap[$key])) {
                    $sets[] = "{$fieldMap[$key]} = ?";
                    $vals[] = $val;
                }
            }
            if (!empty($sets)) {
                $vals[] = $id;
                $pdo->prepare("UPDATE members SET " . implode(', ', $sets) . " WHERE id = ?")->execute($vals);
            }
            $stmt = $pdo->prepare("SELECT * FROM members WHERE id = ?");
            $stmt->execute([$id]);
            jsonResponse(['result' => formatMember($stmt->fetch())]);
            break;

        // ===== MONTHLY DUES =====
        case 'getMonthlyDues':
            $memberId = $input['memberId'] ?? null;
            if ($memberId) {
                $stmt = $pdo->prepare("SELECT * FROM monthly_dues WHERE memberId = ? ORDER BY serial DESC");
                $stmt->execute([$memberId]);
            } else {
                $stmt = $pdo->query("SELECT * FROM monthly_dues ORDER BY serial DESC");
            }
            jsonResponse(['result' => $stmt->fetchAll()]);
            break;

        case 'addMonthlyDue':
            $d = $input['due'];
            $id = generateId();
            $stmt = $pdo->prepare("INSERT INTO monthly_dues (id, memberId, month, amount, status, paidDate, receiver, receiptUrl) VALUES (?,?,?,?,?,?,?,?)");
            $stmt->execute([$id, $d['memberId'], $d['month'], $d['amount'], $d['status'] ?? 'unpaid', $d['paidDate'] ?? '', $d['receiver'] ?? '', $d['receiptUrl'] ?? '']);
            $d['id'] = $id;
            jsonResponse(['result' => $d]);
            break;

        // ===== BULK MONTHLY DUES (একসাথে অনেক মাস) =====
        case 'bulkAddMonthlyDues':
            $dues = $input['dues'] ?? [];
            if (empty($dues)) {
                jsonResponse(['result' => ['inserted' => 0, 'records' => []]]);
                break;
            }
            $pdo->beginTransaction();
            try {
                $stmt = $pdo->prepare("INSERT INTO monthly_dues (id, memberId, month, amount, status, paidDate, receiver, receiptUrl) VALUES (?,?,?,?,?,?,?,?)");
                $results = [];
                foreach ($dues as $d) {
                    $id = generateId();
                    $stmt->execute([$id, $d['memberId'], $d['month'], $d['amount'], $d['status'] ?? 'paid', $d['paidDate'] ?? '', $d['receiver'] ?? '', $d['receiptUrl'] ?? '']);
                    $d['id'] = $id;
                    $results[] = $d;
                }
                $pdo->commit();
                jsonResponse(['result' => ['inserted' => count($results), 'records' => $results]]);
            } catch (Exception $e) {
                $pdo->rollBack();
                throw $e;
            }
            break;

        case 'updateMonthlyDue':
            $id = $input['id'];
            $d = $input['due'];
            $sets = [];
            $vals = [];
            foreach (['amount', 'status', 'paidDate', 'receiver', 'receiptUrl'] as $f) {
                if (isset($d[$f])) { $sets[] = "$f = ?"; $vals[] = $d[$f]; }
            }
            if ($sets) { $vals[] = $id; $pdo->prepare("UPDATE monthly_dues SET " . implode(', ', $sets) . " WHERE id = ?")->execute($vals); }
            $stmt = $pdo->prepare("SELECT * FROM monthly_dues WHERE id = ?"); $stmt->execute([$id]);
            jsonResponse(['result' => $stmt->fetch()]);
            break;

        // ===== ANNUAL DUES =====
        case 'getAnnualDues':
            $memberId = $input['memberId'] ?? null;
            if ($memberId) {
                $stmt = $pdo->prepare("SELECT * FROM annual_dues WHERE memberId = ? ORDER BY serial DESC");
                $stmt->execute([$memberId]);
            } else {
                $stmt = $pdo->query("SELECT * FROM annual_dues ORDER BY serial DESC");
            }
            $dues = $stmt->fetchAll();
            foreach ($dues as &$due) {
                $ps = $pdo->prepare("SELECT * FROM annual_due_payments WHERE dueId = ?");
                $ps->execute([$due['id']]);
                $due['payments'] = $ps->fetchAll();
            }
            jsonResponse(['result' => $dues]);
            break;

        case 'addAnnualDue':
            $d = $input['due'];
            $id = generateId();
            $stmt = $pdo->prepare("INSERT INTO annual_dues (id, memberId, year, totalAmount, amount, status, paidDate, receiver, receiptUrl) VALUES (?,?,?,?,?,?,?,?,?)");
            $stmt->execute([$id, $d['memberId'], $d['year'], $d['totalAmount'] ?? 0, $d['amount'] ?? 0, $d['status'] ?? 'unpaid', $d['paidDate'] ?? '', $d['receiver'] ?? '', $d['receiptUrl'] ?? '']);
            $d['id'] = $id;
            jsonResponse(['result' => $d]);
            break;

        case 'updateAnnualDue':
            $id = $input['id'];
            $d = $input['due'];
            $sets = []; $vals = [];
            foreach (['totalAmount', 'amount', 'status', 'paidDate', 'receiver', 'receiptUrl'] as $f) {
                if (isset($d[$f])) { $sets[] = "$f = ?"; $vals[] = $d[$f]; }
            }
            if ($sets) { $vals[] = $id; $pdo->prepare("UPDATE annual_dues SET " . implode(', ', $sets) . " WHERE id = ?")->execute($vals); }
            $stmt = $pdo->prepare("SELECT * FROM annual_dues WHERE id = ?"); $stmt->execute([$id]);
            jsonResponse(['result' => $stmt->fetch()]);
            break;

        case 'addAnnualDuePayment':
            $dueId = $input['dueId'];
            $p = $input['payment'];
            $id = generateId();
            $stmt = $pdo->prepare("INSERT INTO annual_due_payments (id, dueId, amount, paidDate, receiver, receiptNumber, receiptUrl) VALUES (?,?,?,?,?,?,?)");
            $stmt->execute([$id, $dueId, $p['amount'], $p['paidDate'] ?? '', $p['receiver'] ?? '', $p['receiptNumber'] ?? '', $p['receiptUrl'] ?? '']);
            // Update total paid
            $pdo->prepare("UPDATE annual_dues SET amount = amount + ? WHERE id = ?")->execute([$p['amount'], $dueId]);
            $stmt = $pdo->prepare("SELECT * FROM annual_dues WHERE id = ?"); $stmt->execute([$dueId]);
            $due = $stmt->fetch();
            $ps = $pdo->prepare("SELECT * FROM annual_due_payments WHERE dueId = ?"); $ps->execute([$dueId]);
            $due['payments'] = $ps->fetchAll();
            jsonResponse(['result' => $due]);
            break;

        // ===== SPECIAL DUES =====
        case 'getSpecialDues':
            $memberId = $input['memberId'] ?? null;
            if ($memberId) {
                $stmt = $pdo->prepare("SELECT * FROM special_dues WHERE memberId = ? ORDER BY serial DESC");
                $stmt->execute([$memberId]);
            } else {
                $stmt = $pdo->query("SELECT * FROM special_dues ORDER BY serial DESC");
            }
            $dues = $stmt->fetchAll();
            foreach ($dues as &$due) {
                $ps = $pdo->prepare("SELECT * FROM special_due_payments WHERE dueId = ?");
                $ps->execute([$due['id']]);
                $due['payments'] = $ps->fetchAll();
            }
            jsonResponse(['result' => $dues]);
            break;

        case 'addSpecialDue':
            $d = $input['due'];
            $id = generateId();
            $stmt = $pdo->prepare("INSERT INTO special_dues (id, memberId, title, totalAmount, amount, status, paidDate, receiver, receiptUrl) VALUES (?,?,?,?,?,?,?,?,?)");
            $stmt->execute([$id, $d['memberId'], $d['title'], $d['totalAmount'] ?? 0, $d['amount'] ?? 0, $d['status'] ?? 'unpaid', $d['paidDate'] ?? '', $d['receiver'] ?? '', $d['receiptUrl'] ?? '']);
            $d['id'] = $id;
            jsonResponse(['result' => $d]);
            break;

        case 'updateSpecialDue':
            $id = $input['id']; $d = $input['due']; $sets = []; $vals = [];
            foreach (['totalAmount', 'amount', 'status', 'paidDate', 'receiver', 'receiptUrl', 'title'] as $f) {
                if (isset($d[$f])) { $sets[] = "$f = ?"; $vals[] = $d[$f]; }
            }
            if ($sets) { $vals[] = $id; $pdo->prepare("UPDATE special_dues SET " . implode(', ', $sets) . " WHERE id = ?")->execute($vals); }
            $stmt = $pdo->prepare("SELECT * FROM special_dues WHERE id = ?"); $stmt->execute([$id]);
            jsonResponse(['result' => $stmt->fetch()]);
            break;

        case 'addSpecialDuePayment':
            $dueId = $input['dueId']; $p = $input['payment']; $id = generateId();
            $stmt = $pdo->prepare("INSERT INTO special_due_payments (id, dueId, amount, paidDate, receiver, receiptNumber, receiptUrl) VALUES (?,?,?,?,?,?,?)");
            $stmt->execute([$id, $dueId, $p['amount'], $p['paidDate'] ?? '', $p['receiver'] ?? '', $p['receiptNumber'] ?? '', $p['receiptUrl'] ?? '']);
            $pdo->prepare("UPDATE special_dues SET amount = amount + ? WHERE id = ?")->execute([$p['amount'], $dueId]);
            $stmt = $pdo->prepare("SELECT * FROM special_dues WHERE id = ?"); $stmt->execute([$dueId]);
            $due = $stmt->fetch();
            $ps = $pdo->prepare("SELECT * FROM special_due_payments WHERE dueId = ?"); $ps->execute([$dueId]);
            $due['payments'] = $ps->fetchAll();
            jsonResponse(['result' => $due]);
            break;

        // ===== SPECIAL DUE DEFINITIONS =====
        case 'getSpecialDueDefinitions':
            $stmt = $pdo->query("SELECT * FROM special_due_definitions ORDER BY serial DESC");
            jsonResponse(['result' => $stmt->fetchAll()]);
            break;

        case 'addSpecialDueDefinition':
            $d = $input['definition']; $id = generateId();
            $pdo->prepare("INSERT INTO special_due_definitions (id, title, amount, description, createdAt) VALUES (?,?,?,?,?)")
                ->execute([$id, $d['title'], $d['amount'], $d['description'] ?? '', date('Y-m-d H:i:s')]);
            $d['id'] = $id;
            jsonResponse(['result' => $d]);
            break;

        case 'deleteSpecialDueDefinition':
            $pdo->prepare("DELETE FROM special_due_definitions WHERE id = ?")->execute([$input['id']]);
            jsonResponse(['result' => ['success' => true]]);
            break;

        // ===== EXPENSES =====
        case 'getExpenses':
            jsonResponse(['result' => $pdo->query("SELECT * FROM expenses ORDER BY serial DESC")->fetchAll()]);
            break;

        case 'addExpense':
            $e = $input['expense']; $id = generateId();
            $pdo->prepare("INSERT INTO expenses (id, description, amount, date, category, approvedBy) VALUES (?,?,?,?,?,?)")
                ->execute([$id, $e['description'], $e['amount'], $e['date'] ?? '', $e['category'] ?? '', $e['approvedBy'] ?? '']);
            $e['id'] = $id;
            jsonResponse(['result' => $e]);
            break;

        // ===== INVESTMENTS =====
        case 'getInvestments':
            $stmt = $pdo->query("SELECT * FROM investments ORDER BY serial DESC");
            $invs = $stmt->fetchAll();
            foreach ($invs as &$inv) {
                $ps = $pdo->prepare("SELECT * FROM investment_payments WHERE investmentId = ?");
                $ps->execute([$inv['id']]);
                $inv['payments'] = $ps->fetchAll();
            }
            jsonResponse(['result' => $invs]);
            break;

        case 'addInvestment':
            $i = $input['investment']; $id = generateId();
            $pdo->prepare("INSERT INTO investments (id, description, amount, date, type, status, recipientName, recipientPhone, recipientAddress, recipientNidUrl, agreementUrl, totalInstallments, installmentAmount, returnAmount, returnDate, profitAmount, lossAmount, totalPaid, approvedBy, adminId) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
                ->execute([$id, $i['description'], $i['amount'], $i['date'] ?? '', $i['type'] ?? '', $i['status'] ?? 'active', $i['recipientName'] ?? '', $i['recipientPhone'] ?? '', $i['recipientAddress'] ?? '', $i['recipientNidUrl'] ?? '', $i['agreementUrl'] ?? '', $i['totalInstallments'] ?? 0, $i['installmentAmount'] ?? 0, $i['returnAmount'] ?? 0, $i['returnDate'] ?? '', $i['profitAmount'] ?? 0, $i['lossAmount'] ?? 0, $i['totalPaid'] ?? 0, $i['approvedBy'] ?? '', $i['adminId'] ?? '']);
            $i['id'] = $id;
            jsonResponse(['result' => $i]);
            break;

        case 'updateInvestment':
            $id = $input['id']; $i = $input['investment']; $sets = []; $vals = [];
            $fields = ['description','amount','date','type','status','recipientName','recipientPhone','recipientAddress','recipientNidUrl','agreementUrl','totalInstallments','installmentAmount','returnAmount','returnDate','profitAmount','lossAmount','totalPaid','approvedBy','adminId'];
            foreach ($fields as $f) {
                if (isset($i[$f])) { $sets[] = "$f = ?"; $vals[] = $i[$f]; }
            }
            if ($sets) { $vals[] = $id; $pdo->prepare("UPDATE investments SET " . implode(', ', $sets) . " WHERE id = ?")->execute($vals); }
            $stmt = $pdo->prepare("SELECT * FROM investments WHERE id = ?"); $stmt->execute([$id]);
            $inv = $stmt->fetch();
            $ps = $pdo->prepare("SELECT * FROM investment_payments WHERE investmentId = ?"); $ps->execute([$id]);
            $inv['payments'] = $ps->fetchAll();
            jsonResponse(['result' => $inv]);
            break;

        case 'addInvestmentPayment':
            $invId = $input['investmentId']; $p = $input['payment']; $id = generateId();
            $pdo->prepare("INSERT INTO investment_payments (id, investmentId, amount, paidDate, receiptUrl, note, type) VALUES (?,?,?,?,?,?,?)")
                ->execute([$id, $invId, $p['amount'], $p['paidDate'] ?? '', $p['receiptUrl'] ?? '', $p['note'] ?? '', $p['type'] ?? 'installment']);
            $pdo->prepare("UPDATE investments SET totalPaid = totalPaid + ? WHERE id = ?")->execute([$p['amount'], $invId]);
            $stmt = $pdo->prepare("SELECT * FROM investments WHERE id = ?"); $stmt->execute([$invId]);
            $inv = $stmt->fetch();
            $ps = $pdo->prepare("SELECT * FROM investment_payments WHERE investmentId = ?"); $ps->execute([$invId]);
            $inv['payments'] = $ps->fetchAll();
            jsonResponse(['result' => $inv]);
            break;

        // ===== GROUPS =====
        case 'getGroups':
            $stmt = $pdo->query("SELECT * FROM groups_table ORDER BY serial DESC");
            $groups = $stmt->fetchAll();
            foreach ($groups as &$g) {
                if ($g['monthlyRates']) $g['monthlyRates'] = json_decode($g['monthlyRates'], true);
            }
            jsonResponse(['result' => $groups]);
            break;

        case 'addGroup':
            $g = $input['group']; $id = generateId();
            $pdo->prepare("INSERT INTO groups_table (id, name, startDate, description, annualDueAmount, monthlyRates, createdAt) VALUES (?,?,?,?,?,?,?)")
                ->execute([$id, $g['name'], $g['startDate'] ?? '', $g['description'] ?? '', $g['annualDueAmount'] ?? 0, json_encode($g['monthlyRates'] ?? []), date('Y-m-d H:i:s')]);
            $g['id'] = $id; $g['createdAt'] = date('Y-m-d H:i:s');
            jsonResponse(['result' => $g]);
            break;

        case 'updateGroup':
            $id = $input['id']; $g = $input['group']; $sets = []; $vals = [];
            foreach (['name', 'startDate', 'description', 'annualDueAmount'] as $f) {
                if (isset($g[$f])) { $sets[] = "$f = ?"; $vals[] = $g[$f]; }
            }
            if (isset($g['monthlyRates'])) { $sets[] = "monthlyRates = ?"; $vals[] = json_encode($g['monthlyRates']); }
            if ($sets) { $vals[] = $id; $pdo->prepare("UPDATE groups_table SET " . implode(', ', $sets) . " WHERE id = ?")->execute($vals); }
            $stmt = $pdo->prepare("SELECT * FROM groups_table WHERE id = ?"); $stmt->execute([$id]);
            $result = $stmt->fetch();
            if ($result['monthlyRates']) $result['monthlyRates'] = json_decode($result['monthlyRates'], true);
            jsonResponse(['result' => $result]);
            break;

        case 'deleteGroup':
            $pdo->prepare("DELETE FROM groups_table WHERE id = ?")->execute([$input['id']]);
            jsonResponse(['result' => ['success' => true]]);
            break;

        // ===== NOTIFICATIONS =====
        case 'getNotifications':
            jsonResponse(['result' => $pdo->query("SELECT * FROM notifications ORDER BY serial DESC")->fetchAll()]);
            break;

        case 'sendNotification':
            $n = $input['notification']; $id = generateId();
            $pdo->prepare("INSERT INTO notifications (id, title, message, target, createdBy, createdByName, createdAt, readBy, dismissedBy) VALUES (?,?,?,?,?,?,?,?,?)")
                ->execute([$id, $n['title'], $n['message'], $n['target'] ?? 'all', $n['createdBy'] ?? '', $n['createdByName'] ?? '', date('Y-m-d H:i:s'), '', '']);
            $n['id'] = $id;
            jsonResponse(['result' => $n]);
            break;

        case 'markNotificationRead':
            $stmt = $pdo->prepare("SELECT readBy FROM notifications WHERE id = ?");
            $stmt->execute([$input['notificationId']]);
            $row = $stmt->fetch();
            $readBy = $row['readBy'] ? $row['readBy'] . ',' . $input['memberId'] : $input['memberId'];
            $pdo->prepare("UPDATE notifications SET readBy = ? WHERE id = ?")->execute([$readBy, $input['notificationId']]);
            jsonResponse(['result' => ['success' => true]]);
            break;

        case 'dismissNotification':
            $stmt = $pdo->prepare("SELECT dismissedBy FROM notifications WHERE id = ?");
            $stmt->execute([$input['notificationId']]);
            $row = $stmt->fetch();
            $dBy = $row['dismissedBy'] ? $row['dismissedBy'] . ',' . $input['memberId'] : $input['memberId'];
            $pdo->prepare("UPDATE notifications SET dismissedBy = ? WHERE id = ?")->execute([$dBy, $input['notificationId']]);
            jsonResponse(['result' => ['success' => true]]);
            break;

        case 'deleteNotification':
            $pdo->prepare("DELETE FROM notifications WHERE id = ?")->execute([$input['notificationId']]);
            jsonResponse(['result' => ['success' => true]]);
            break;

        // ===== PAYMENT RECORDS =====
        case 'getPaymentRecords':
            $memberId = $input['memberId'] ?? null;
            if ($memberId) {
                $stmt = $pdo->prepare("SELECT * FROM payment_records WHERE memberId = ? ORDER BY serial DESC");
                $stmt->execute([$memberId]);
            } else {
                $stmt = $pdo->query("SELECT * FROM payment_records ORDER BY serial DESC");
            }
            $records = $stmt->fetchAll();
            foreach ($records as &$r) {
                if ($r['specialAmounts']) $r['specialAmounts'] = json_decode($r['specialAmounts'], true);
                else $r['specialAmounts'] = [];
            }
            jsonResponse(['result' => $records]);
            break;

        case 'addPaymentRecord':
            $r = $input['record']; $id = generateId();
            $pdo->prepare("INSERT INTO payment_records (id, memberId, memberName, monthFrom, monthTo, monthCount, monthlyAmount, perMonthAmount, annualAmount, specialAmounts, grandTotal, receiptNumber, receiptUrl, receiver, paidDate, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
                ->execute([$id, $r['memberId'], $r['memberName'] ?? '', $r['monthFrom'] ?? '', $r['monthTo'] ?? '', $r['monthCount'] ?? 0, $r['monthlyAmount'] ?? 0, $r['perMonthAmount'] ?? 0, $r['annualAmount'] ?? 0, json_encode($r['specialAmounts'] ?? []), $r['grandTotal'] ?? 0, $r['receiptNumber'] ?? '', $r['receiptUrl'] ?? '', $r['receiver'] ?? '', $r['paidDate'] ?? '', date('Y-m-d H:i:s')]);
            $r['id'] = $id;
            jsonResponse(['result' => $r]);
            break;

        case 'deletePaymentRecord':
            $pdo->prepare("DELETE FROM payment_records WHERE id = ?")->execute([$input['id']]);
            jsonResponse(['result' => ['success' => true]]);
            break;

        // ===== REVERSE PAYMENT ACTIONS =====
        case 'reverseMonthlyDues':
            $memberId = $input['memberId'] ?? '';
            $months = $input['months'] ?? [];
            $reversed = 0;
            if ($memberId && is_array($months)) {
                $stmt = $pdo->prepare("DELETE FROM monthly_dues WHERE memberId = ? AND month = ?");
                foreach ($months as $m) {
                    $stmt->execute([$memberId, $m]);
                    $reversed += $stmt->rowCount();
                }
            }
            queueAutoSync('monthly_dues');
            jsonResponse(['result' => ['success' => true, 'reversed' => $reversed]]);
            break;

        case 'reverseAnnualDuePayment':
            $memberId = $input['memberId'] ?? '';
            $amount = floatval($input['amount'] ?? 0);
            $receiptNumber = trim((string)($input['receiptNumber'] ?? ''));
            $reversed = false;
            if ($memberId) {
                $dues = $pdo->prepare("SELECT id, totalAmount, amount as paidAmount FROM annual_dues WHERE memberId = ? ORDER BY serial DESC, id DESC");
                $dues->execute([$memberId]);
                $allDues = $dues->fetchAll();

                foreach ($allDues as $due) {
                    $paymentStmt = $pdo->prepare("SELECT id, amount, receiptNumber FROM annual_due_payments WHERE dueId = ? ORDER BY serial DESC, id DESC");
                    $paymentStmt->execute([$due['id']]);
                    $payments = $paymentStmt->fetchAll();

                    $targetPaymentId = null;

                    // 1) receipt + amount (সবচেয়ে নির্ভুল)
                    if ($receiptNumber !== '') {
                        foreach ($payments as $payment) {
                            $sameReceipt = trim((string)($payment['receiptNumber'] ?? '')) === $receiptNumber;
                            $sameAmount = abs(floatval($payment['amount'] ?? 0) - $amount) <= 0.01;
                            if ($sameReceipt && ($amount <= 0 || $sameAmount)) {
                                $targetPaymentId = $payment['id'];
                                break;
                            }
                        }
                    }

                    // 2) amount fallback
                    if (!$targetPaymentId && $amount > 0) {
                        foreach ($payments as $payment) {
                            if (abs(floatval($payment['amount'] ?? 0) - $amount) <= 0.01) {
                                $targetPaymentId = $payment['id'];
                                break;
                            }
                        }
                    }

                    // 3) receipt fallback
                    if (!$targetPaymentId && $receiptNumber !== '') {
                        foreach ($payments as $payment) {
                            if (trim((string)($payment['receiptNumber'] ?? '')) === $receiptNumber) {
                                $targetPaymentId = $payment['id'];
                                break;
                            }
                        }
                    }

                    // ফলব্যাক ৪ বাদ — রিসিভে যা আছে শুধু তাই ডিলিট হবে, অন্য কিছু না

                    if ($targetPaymentId) {
                        $pdo->prepare("DELETE FROM annual_due_payments WHERE id = ?")->execute([$targetPaymentId]);

                        $sumStmt = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) as total FROM annual_due_payments WHERE dueId = ?");
                        $sumStmt->execute([$due['id']]);
                        $newTotal = floatval($sumStmt->fetch()['total'] ?? 0);

                        $ta = floatval($due['totalAmount'] ?? 0);
                        $status = $newTotal <= 0 ? 'unpaid' : ($newTotal >= $ta ? 'paid' : 'partial');

                        $latestStmt = $pdo->prepare("SELECT paidDate, receiver, receiptUrl FROM annual_due_payments WHERE dueId = ? ORDER BY serial DESC, id DESC LIMIT 1");
                        $latestStmt->execute([$due['id']]);
                        $latest = $latestStmt->fetch();

                        $pdo->prepare("UPDATE annual_dues SET amount = ?, status = ?, paidDate = ?, receiver = ?, receiptUrl = ? WHERE id = ?")
                            ->execute([
                                $newTotal,
                                $status,
                                $latest['paidDate'] ?? '',
                                $latest['receiver'] ?? '',
                                $latest['receiptUrl'] ?? '',
                                $due['id']
                            ]);
                        $reversed = true;
                        break;
                    }

                    // 5) annual_due_payments-এ কোনো রেকর্ড নেই — রিসিভের exact amount অনুযায়ী কমাও
                    if (count($payments) === 0 && $amount > 0 && floatval($due['paidAmount'] ?? 0) >= $amount) {
                        $currentPaid = floatval($due['paidAmount'] ?? 0);
                        $newTotal = max(0, $currentPaid - $amount);
                        $ta = floatval($due['totalAmount'] ?? 0);
                        $status = $newTotal <= 0 ? 'unpaid' : ($newTotal >= $ta ? 'paid' : 'partial');

                        $pdo->prepare("UPDATE annual_dues SET amount = ?, status = ?, paidDate = ?, receiver = ?, receiptUrl = ? WHERE id = ?")
                            ->execute([
                                $newTotal,
                                $status,
                                $newTotal > 0 ? ($due['paidDate'] ?? '') : '',
                                $newTotal > 0 ? ($due['receiver'] ?? '') : '',
                                $newTotal > 0 ? ($due['receiptUrl'] ?? '') : '',
                                $due['id']
                            ]);
                        $reversed = true;
                        break;
                    }
                }
            }
            queueAutoSync('annual_dues');
            jsonResponse(['result' => ['success' => true, 'reversed' => $reversed]]);
            break;

        case 'reverseSpecialDuePayment':
            $memberId = $input['memberId'] ?? '';
            $title = $input['title'] ?? '';
            $amount = floatval($input['amount'] ?? 0);
            $receiptNumber = trim((string)($input['receiptNumber'] ?? ''));
            $reversed = false;
            if ($memberId && $title) {
                $dues = $pdo->prepare("SELECT id, totalAmount, amount as paidAmount FROM special_dues WHERE memberId = ? AND title = ? ORDER BY serial DESC, id DESC");
                $dues->execute([$memberId, $title]);
                $allDues = $dues->fetchAll();

                foreach ($allDues as $due) {
                    $paymentStmt = $pdo->prepare("SELECT id, amount, receiptNumber FROM special_due_payments WHERE dueId = ? ORDER BY serial DESC, id DESC");
                    $paymentStmt->execute([$due['id']]);
                    $payments = $paymentStmt->fetchAll();

                    $targetPaymentId = null;

                    // 1) receipt + amount
                    if ($receiptNumber !== '') {
                        foreach ($payments as $payment) {
                            $sameReceipt = trim((string)($payment['receiptNumber'] ?? '')) === $receiptNumber;
                            $sameAmount = abs(floatval($payment['amount'] ?? 0) - $amount) <= 0.01;
                            if ($sameReceipt && ($amount <= 0 || $sameAmount)) {
                                $targetPaymentId = $payment['id'];
                                break;
                            }
                        }
                    }

                    // 2) amount fallback
                    if (!$targetPaymentId && $amount > 0) {
                        foreach ($payments as $payment) {
                            if (abs(floatval($payment['amount'] ?? 0) - $amount) <= 0.01) {
                                $targetPaymentId = $payment['id'];
                                break;
                            }
                        }
                    }

                    // 3) receipt fallback
                    if (!$targetPaymentId && $receiptNumber !== '') {
                        foreach ($payments as $payment) {
                            if (trim((string)($payment['receiptNumber'] ?? '')) === $receiptNumber) {
                                $targetPaymentId = $payment['id'];
                                break;
                            }
                        }
                    }

                    // ফলব্যাক ৪ বাদ — রিসিভে যা আছে শুধু তাই ডিলিট হবে, অন্য কিছু না

                    if ($targetPaymentId) {
                        $pdo->prepare("DELETE FROM special_due_payments WHERE id = ?")->execute([$targetPaymentId]);

                        $sumStmt = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) as total FROM special_due_payments WHERE dueId = ?");
                        $sumStmt->execute([$due['id']]);
                        $newTotal = floatval($sumStmt->fetch()['total'] ?? 0);

                        $ta = floatval($due['totalAmount'] ?? 0);
                        $status = $newTotal <= 0 ? 'unpaid' : ($newTotal >= $ta ? 'paid' : 'partial');

                        $latestStmt = $pdo->prepare("SELECT paidDate, receiver, receiptUrl FROM special_due_payments WHERE dueId = ? ORDER BY serial DESC, id DESC LIMIT 1");
                        $latestStmt->execute([$due['id']]);
                        $latest = $latestStmt->fetch();

                        $pdo->prepare("UPDATE special_dues SET amount = ?, status = ?, paidDate = ?, receiver = ?, receiptUrl = ? WHERE id = ?")
                            ->execute([
                                $newTotal,
                                $status,
                                $latest['paidDate'] ?? '',
                                $latest['receiver'] ?? '',
                                $latest['receiptUrl'] ?? '',
                                $due['id']
                            ]);
                        $reversed = true;
                        break;
                    }

                    // 5) sub-payments নেই — রিসিভের exact amount অনুযায়ী কমাও
                    if (count($payments) === 0 && $amount > 0 && floatval($due['paidAmount'] ?? 0) >= $amount) {
                        $currentPaid = floatval($due['paidAmount'] ?? 0);
                        $newTotal = max(0, $currentPaid - $amount);
                        $ta = floatval($due['totalAmount'] ?? 0);
                        $status = $newTotal <= 0 ? 'unpaid' : ($newTotal >= $ta ? 'paid' : 'partial');

                        $pdo->prepare("UPDATE special_dues SET amount = ?, status = ?, paidDate = ?, receiver = ?, receiptUrl = ? WHERE id = ?")
                            ->execute([
                                $newTotal,
                                $status,
                                $newTotal > 0 ? ($due['paidDate'] ?? '') : '',
                                $newTotal > 0 ? ($due['receiver'] ?? '') : '',
                                $newTotal > 0 ? ($due['receiptUrl'] ?? '') : '',
                                $due['id']
                            ]);
                        $reversed = true;
                        break;
                    }
                }
            }
            queueAutoSync('special_dues');
            jsonResponse(['result' => ['success' => true, 'reversed' => $reversed]]);
            break;

        // ===== BANK TRANSACTIONS =====
        case 'getBankTransactions':
            jsonResponse(['result' => $pdo->query("SELECT * FROM bank_transactions ORDER BY serial DESC")->fetchAll()]);
            break;

        case 'addBankTransaction':
            $t = $input['transaction']; $id = generateId();
            $pdo->prepare("INSERT INTO bank_transactions (id, type, amount, date, description, receiptUrl, bankName, accountInfo, recordedBy, adminId, status, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
                ->execute([$id, $t['type'], $t['amount'], $t['date'] ?? '', $t['description'] ?? '', $t['receiptUrl'] ?? '', $t['bankName'] ?? '', $t['accountInfo'] ?? '', $t['recordedBy'] ?? '', $t['adminId'] ?? '', 'pending', date('Y-m-d H:i:s')]);
            $t['id'] = $id;
            jsonResponse(['result' => $t]);
            break;

        case 'deleteBankTransaction':
            $pdo->prepare("DELETE FROM bank_transactions WHERE id = ?")->execute([$input['id']]);
            jsonResponse(['result' => ['success' => true]]);
            break;

        case 'approveBankTransaction':
            $pdo->prepare("UPDATE bank_transactions SET status = 'approved' WHERE id = ?")->execute([$input['id']]);
            jsonResponse(['result' => ['success' => true]]);
            break;

        // ===== PAYMENT REQUESTS =====
        case 'getPaymentRequests':
            $memberId = $input['memberId'] ?? null;
            if ($memberId) {
                $stmt = $pdo->prepare("SELECT * FROM payment_requests WHERE memberId = ? ORDER BY serial DESC");
                $stmt->execute([$memberId]);
            } else {
                $stmt = $pdo->query("SELECT * FROM payment_requests ORDER BY serial DESC");
            }
            jsonResponse(['result' => $stmt->fetchAll()]);
            break;

        case 'addPaymentRequest':
            $r = $input['request']; $id = generateId();
            $pdo->prepare("INSERT INTO payment_requests (id, memberId, memberName, assignedAdmin, monthFrom, monthTo, monthCount, monthlyAmount, perMonthAmount, annualAmount, grandTotal, paymentMethod, paymentProofUrl, status, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
                ->execute([$id, $r['memberId'], $r['memberName'] ?? '', $r['assignedAdmin'] ?? '', $r['monthFrom'] ?? '', $r['monthTo'] ?? '', $r['monthCount'] ?? 0, $r['monthlyAmount'] ?? 0, $r['perMonthAmount'] ?? 0, $r['annualAmount'] ?? 0, $r['grandTotal'] ?? 0, $r['paymentMethod'] ?? 'cash', $r['paymentProofUrl'] ?? '', 'pending', date('Y-m-d H:i:s')]);
            $r['id'] = $id;
            jsonResponse(['result' => $r]);
            break;

        case 'approvePaymentRequest':
            $id = $input['id']; $d = $input['data'];
            $pdo->prepare("UPDATE payment_requests SET status = 'approved', adminNote = ?, reviewedBy = ?, reviewedAt = ?, monthlyAmount = COALESCE(?, monthlyAmount), perMonthAmount = COALESCE(?, perMonthAmount), annualAmount = COALESCE(?, annualAmount), grandTotal = COALESCE(?, grandTotal) WHERE id = ?")
                ->execute([$d['adminNote'] ?? '', $d['reviewedBy'] ?? '', date('Y-m-d H:i:s'), $d['monthlyAmount'] ?? null, $d['perMonthAmount'] ?? null, $d['annualAmount'] ?? null, $d['grandTotal'] ?? null, $id]);
            $stmt = $pdo->prepare("SELECT * FROM payment_requests WHERE id = ?"); $stmt->execute([$id]);
            jsonResponse(['result' => $stmt->fetch()]);
            break;

        case 'rejectPaymentRequest':
            $id = $input['id']; $d = $input['data'];
            $pdo->prepare("UPDATE payment_requests SET status = 'rejected', adminNote = ?, reviewedBy = ?, reviewedAt = ? WHERE id = ?")
                ->execute([$d['adminNote'], $d['reviewedBy'], date('Y-m-d H:i:s'), $id]);
            $stmt = $pdo->prepare("SELECT * FROM payment_requests WHERE id = ?"); $stmt->execute([$id]);
            jsonResponse(['result' => $stmt->fetch()]);
            break;

        // ===== SETTINGS =====
        case 'getSettings':
            $stmt = $pdo->query("SELECT * FROM app_settings WHERE id = 1");
            $s = $stmt->fetch();
            jsonResponse(['result' => $s ?: ['monthlyAmount' => 0, 'orgName' => '', 'orgDescription' => '']]);
            break;

        // ===== SMS =====
        case 'getSmsSettings':
            $stmt = $pdo->query("SELECT config FROM sms_settings WHERE id = 1");
            $row = $stmt->fetch();
            jsonResponse(['result' => $row ? json_decode($row['config'], true) : null]);
            break;

        case 'saveSmsSettings':
            $config = json_encode($input['config']);
            $pdo->prepare("INSERT INTO sms_settings (id, config) VALUES (1, ?) ON DUPLICATE KEY UPDATE config = ?")->execute([$config, $config]);
            jsonResponse(['result' => ['success' => true]]);
            break;

        // ===== WITHDRAWALS =====
        case 'getWithdrawals':
            $memberId = $input['memberId'] ?? null;
            if ($memberId) {
                $stmt = $pdo->prepare("SELECT * FROM withdrawals WHERE memberId = ? ORDER BY serial DESC");
                $stmt->execute([$memberId]);
            } else {
                $stmt = $pdo->query("SELECT * FROM withdrawals ORDER BY serial DESC");
            }
            jsonResponse(['result' => $stmt->fetchAll()]);
            break;

        case 'addWithdrawal':
            $w = $input['withdrawal']; $id = generateId();
            $pdo->prepare("INSERT INTO withdrawals (id, memberId, amount, totalDeposited, adminId, adminName, applicationUrl, note, date, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?)")
                ->execute([$id, $w['memberId'], $w['amount'], $w['totalDeposited'] ?? 0, $w['adminId'] ?? '', $w['adminName'] ?? '', $w['applicationUrl'] ?? '', $w['note'] ?? '', $w['date'] ?? '', date('Y-m-d H:i:s')]);
            $w['id'] = $id;
            jsonResponse(['result' => $w]);
            break;

        // ===== RECEIPT LOOKUP =====
        case 'lookupReceipt':
            $rn = $input['receiptNumber'] ?? '';
            $stmt = $pdo->prepare("SELECT receiptUrl FROM monthly_dues WHERE receiptUrl LIKE ? LIMIT 1");
            $stmt->execute(["%$rn%"]);
            $row = $stmt->fetch();
            jsonResponse(['result' => $row ? ['found' => true, 'receiptUrl' => $row['receiptUrl']] : ['found' => false]]);
            break;

        // ===== LICENSE VALIDATION =====
        case 'validateLicense':
            $key = $input['license_key'] ?? '';
            $stmt = $pdo->prepare("SELECT * FROM licenses WHERE license_key = ? AND status = 'active'");
            $stmt->execute([$key]);
            $lic = $stmt->fetch();
            if ($lic) {
                if ($lic['type'] !== 'lifetime' && $lic['expires_at'] && strtotime($lic['expires_at']) < time()) {
                    $pdo->prepare("UPDATE licenses SET status = 'expired' WHERE id = ?")->execute([$lic['id']]);
                    jsonResponse(['result' => ['valid' => false, 'reason' => 'মেয়াদ শেষ']]);
                }
                jsonResponse(['result' => ['valid' => true, 'license' => $lic]]);
            }
            jsonResponse(['result' => ['valid' => false, 'reason' => 'লাইসেন্স পাওয়া যায়নি']]);
            break;

        // ===== FINANCE SUMMARY =====
        case 'getFinanceSummary':
            $monthlyCollected = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM monthly_dues WHERE status = 'paid'")->fetchColumn();
            $annualCollected = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM annual_dues")->fetchColumn();
            $specialCollected = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM special_dues")->fetchColumn();
            $totalExpense = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM expenses")->fetchColumn();
            $bankBalance = $pdo->query("SELECT COALESCE(SUM(CASE WHEN type='deposit' AND status='approved' THEN amount WHEN type='withdrawal' THEN -amount ELSE 0 END),0) FROM bank_transactions")->fetchColumn();
            $totalInvestment = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM investments")->fetchColumn();
            $totalReturn = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM investment_payments WHERE type = 'return'")->fetchColumn();
            $totalWithdrawals = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM withdrawals")->fetchColumn();
            $totalAddFee = $pdo->query("SELECT COALESCE(SUM(addFee),0) FROM members")->fetchColumn();
            $profitAmount = $pdo->query("SELECT COALESCE(SUM(profitAmount),0) FROM investments WHERE status = 'completed'")->fetchColumn();

            $totalIncome = (float)$monthlyCollected + (float)$annualCollected + (float)$specialCollected + (float)$profitAmount + (float)$totalAddFee;
            $totalBalance = $totalIncome - (float)$totalExpense - (float)$totalWithdrawals;
            $cashInHand = $totalBalance - (float)$bankBalance;

            jsonResponse(['result' => [
                'totalBalance' => $totalBalance,
                'cashInHand' => $cashInHand,
                'bankBalance' => (float)$bankBalance,
                'totalIncome' => $totalIncome,
                'totalExpense' => (float)$totalExpense,
                'totalInvestment' => (float)$totalInvestment,
                'totalReturn' => (float)$totalReturn,
                'totalWithdrawals' => (float)$totalWithdrawals,
                'recentTransactions' => [],
            ]]);
            break;

        // ===== DASHBOARD SUMMARY =====
        case 'getDashboardSummary':
            $totalMembers = $pdo->query("SELECT COUNT(*) FROM members WHERE role != 'administrator'")->fetchColumn();
            $monthlyCollected = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM monthly_dues WHERE status = 'paid'")->fetchColumn();
            $annualCollected = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM annual_dues")->fetchColumn();
            $specialCollected = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM special_dues")->fetchColumn();
            $totalExpense = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM expenses")->fetchColumn();
            $bankBalance = $pdo->query("SELECT COALESCE(SUM(CASE WHEN type='deposit' AND status='approved' THEN amount WHEN type='withdrawal' THEN -amount ELSE 0 END),0) FROM bank_transactions")->fetchColumn();
            $totalInvestment = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM investments WHERE status = 'active'")->fetchColumn();
            $totalReturn = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM investment_payments WHERE type = 'return'")->fetchColumn();
            $totalWithdrawals = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM withdrawals")->fetchColumn();
            $totalAddFee = $pdo->query("SELECT COALESCE(SUM(addFee),0) FROM members")->fetchColumn();
            $profitAmount = $pdo->query("SELECT COALESCE(SUM(profitAmount),0) FROM investments")->fetchColumn();
            $lossAmount = $pdo->query("SELECT COALESCE(SUM(lossAmount),0) FROM investments")->fetchColumn();

            $totalCollected = $monthlyCollected + $annualCollected + $specialCollected + $profitAmount + $totalAddFee;

            jsonResponse(['result' => [
                'totalMembers' => (int)$totalMembers,
                'totalCollected' => (float)$totalCollected,
                'monthlyCollected' => (float)$monthlyCollected,
                'annualCollected' => (float)$annualCollected,
                'specialCollected' => (float)$specialCollected,
                'totalExpense' => (float)$totalExpense,
                'bankBalance' => (float)$bankBalance,
                'totalDue' => 0,
                'adminCash' => 0,
                'totalInvestment' => (float)$totalInvestment,
                'totalReturn' => (float)$totalReturn,
                'totalWithdrawals' => (float)$totalWithdrawals,
                'investmentProfit' => (float)$profitAmount,
                'investmentLoss' => (float)$lossAmount,
                'currentInvestmentLocked' => (float)$totalInvestment - (float)$totalReturn,
                'totalAddFee' => (float)$totalAddFee,
                'membersFullyPaid' => 0,
                'membersPartialPaid' => 0,
                'membersUnpaid' => 0,
            ]]);
            break;

        // ===== DATA EXPORT (for migration to Google Sheets) =====
        case 'exportAllData':
            $data = [];
            $tables = ['members', 'monthly_dues', 'annual_dues', 'annual_due_payments', 'special_dues', 'special_due_payments', 'special_due_definitions', 'expenses', 'investments', 'investment_payments', 'groups_table', 'notifications', 'payment_records', 'payment_requests', 'bank_transactions', 'withdrawals', 'samiti_registry'];
            foreach ($tables as $t) {
                try { $data[$t] = $pdo->query("SELECT * FROM $t")->fetchAll(); } catch (Exception $e) { $data[$t] = []; }
            }
            jsonResponse(['result' => $data]);
            break;

        // ===== DATA IMPORT (for migration from Google Sheets) =====
        case 'importData':
            $table = $input['table'] ?? '';
            $rows = $input['rows'] ?? [];
            $imported = 0;
            $skipped = 0;
            if ($table && $rows) {
                // FK চেক বন্ধ করো যাতে যেকোনো অর্ডারে ইমপোর্ট করা যায়
                $pdo->exec("SET FOREIGN_KEY_CHECKS = 0");
                
                // টেবিলের আসল কলামগুলো জেনে নাও
                $colStmt = $pdo->query("SHOW COLUMNS FROM `$table`");
                $validColumns = [];
                while ($col = $colStmt->fetch()) {
                    $validColumns[] = $col['Field'];
                }
                
                foreach ($rows as $row) {
                    // শুধু ভ্যালিড কলামগুলো রাখো, বাকি বাদ দাও
                    $filteredRow = [];
                    foreach ($row as $key => $val) {
                        if (in_array($key, $validColumns)) {
                            $filteredRow[$key] = $val;
                        }
                    }
                    if (empty($filteredRow)) { $skipped++; continue; }
                    
                    $cols = array_keys($filteredRow);
                    $placeholders = str_repeat('?,', count($cols) - 1) . '?';
                    // REPLACE INTO ব্যবহার করো যাতে পুনরায় মাইগ্রেশনে আপডেট হয়
                    $sql = "REPLACE INTO `$table` (`" . implode('`,`', $cols) . "`) VALUES ($placeholders)";
                    try {
                        $pdo->prepare($sql)->execute(array_values($filteredRow));
                        $imported++;
                    } catch (Exception $e) { 
                        $skipped++;
                        error_log("Import error in $table: " . $e->getMessage());
                    }
                }
                
                $pdo->exec("SET FOREIGN_KEY_CHECKS = 1");
            }
            jsonResponse(['result' => ['success' => true, 'imported' => $imported, 'skipped' => $skipped]]);
            break;

        // ===== REGISTRY (Mother Sheet) =====
        case 'register':
            $code = strtoupper(trim($input['code'] ?? ''));
            $name = trim($input['name'] ?? '');
            $scriptUrl = trim($input['script_url'] ?? '');
            if (!$code || !$name) { jsonResponse(['error' => 'কোড ও নাম আবশ্যক'], 400); break; }
            // Check duplicate
            $stmt = $pdo->prepare("SELECT code FROM samiti_registry WHERE code = ?");
            $stmt->execute([$code]);
            if ($stmt->fetch()) {
                jsonResponse(['error' => "এই সমিতি কোড ('$code') আগে থেকেই ব্যবহৃত হয়েছে।"], 400);
                break;
            }
            $autoId = 'SM-' . str_pad($pdo->query("SELECT COUNT(*) FROM samiti_registry")->fetchColumn() + 1, 4, '0', STR_PAD_LEFT);
            $id = uniqid('reg_');
            $stmt = $pdo->prepare("INSERT INTO samiti_registry (id, code, name, script_url, auto_id) VALUES (?, ?, ?, ?, ?)");
            $stmt->execute([$id, $code, $name, $scriptUrl, $autoId]);
            jsonResponse(['result' => ['success' => true, 'auto_id' => $autoId]]);
            break;

        case 'check_code':
            $code = strtoupper(trim($input['code'] ?? ''));
            $stmt = $pdo->prepare("SELECT name FROM samiti_registry WHERE code = ?");
            $stmt->execute([$code]);
            $row = $stmt->fetch();
            jsonResponse(['result' => $row ? ['exists' => true, 'name' => $row['name']] : ['exists' => false]]);
            break;

        case 'generate_code':
            $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            $attempts = 0;
            do {
                $len = rand(4, 6);
                $newCode = '';
                for ($i = 0; $i < $len; $i++) $newCode .= $chars[rand(0, strlen($chars) - 1)];
                $stmt = $pdo->prepare("SELECT code FROM samiti_registry WHERE code = ?");
                $stmt->execute([$newCode]);
                $attempts++;
            } while ($stmt->fetch() && $attempts < 100);
            jsonResponse(['result' => ['code' => $newCode]]);
            break;

        case 'lookup':
            $code = strtoupper(trim($input['code'] ?? ''));
            $stmt = $pdo->prepare("SELECT name, script_url FROM samiti_registry WHERE code = ?");
            $stmt->execute([$code]);
            $row = $stmt->fetch();
            if ($row) {
                jsonResponse(['result' => ['script_url' => $row['script_url'], 'name' => $row['name']]]);
            } else {
                jsonResponse(['error' => 'সমিতি কোডটি পাওয়া যায়নি'], 404);
            }
            break;

        case 'getRegistryConfig':
            $code = strtoupper(trim($input['code'] ?? ''));
            ensureSamitiRegistrySchema($pdo);
            $stmt = $pdo->prepare("SELECT backend_type, mysql_api_url, mysql_api_token, dual_sync, file_storage FROM samiti_registry WHERE code = ?");
            $stmt->execute([$code]);
            $row = $stmt->fetch();
            if ($row) {
                $row['dual_sync'] = (bool)$row['dual_sync'];
                jsonResponse(['result' => $row]);
            } else {
                jsonResponse(['result' => null]);
            }
            break;

        case 'saveRegistryConfig':
            $code = strtoupper(trim($input['code'] ?? ''));
            $config = $input['config'] ?? [];
            if (!$code) {
                jsonResponse(['result' => ['success' => false, 'error' => 'Code missing']], 400);
                break;
            }

            ensureSamitiRegistryRow($pdo, $code, $config['samiti_name'] ?? $code);

            $bt = $config['backend_type'] ?? 'google_sheets';
            $mUrl = $config['mysql_api_url'] ?? '';
            $mToken = $config['mysql_api_token'] ?? '';
            $ds = !empty($config['dual_sync']) ? 1 : 0;
            $fs = $config['file_storage'] ?? 'google_drive';

            $stmt = $pdo->prepare("UPDATE samiti_registry SET backend_type=?, mysql_api_url=?, mysql_api_token=?, dual_sync=?, file_storage=? WHERE code=?");
            $stmt->execute([$bt, $mUrl, $mToken, $ds, $fs, $code]);
            jsonResponse(['result' => ['success' => true]]);
            break;

        case 'loadLicenseFromRegistry':
            $code = strtoupper(trim($input['code'] ?? ''));
            ensureSamitiRegistrySchema($pdo);
            $stmt = $pdo->prepare("SELECT code, name, license_key, license_type, license_expires_at FROM samiti_registry WHERE code = ?");
            $stmt->execute([$code]);
            $row = $stmt->fetch();
            if ($row && $row['license_key']) {
                jsonResponse(['result' => $row]);
            } else {
                jsonResponse(['result' => null]);
            }
            break;

        case 'saveLicenseToRegistry':
            $code = strtoupper(trim($input['code'] ?? ''));
            $licKey = $input['license_key'] ?? '';
            $licType = $input['license_type'] ?? '';
            $licExpires = $input['license_expires_at'] ?? '';
            $samitiName = $input['samiti_name'] ?? '';
            $activatedAt = $input['activated_at'] ?? date('Y-m-d H:i:s');
            $status = $input['status'] ?? 'active';

            ensureSamitiRegistryRow($pdo, $code, $samitiName ?: $code);
            ensureLicensesSchema($pdo);

            $stmt = $pdo->prepare("UPDATE samiti_registry SET license_key=?, license_type=?, license_expires_at=? WHERE code=?");
            $stmt->execute([$licKey, $licType, $licExpires, $code]);

            if ($licKey) {
                $chk = $pdo->prepare("SELECT id FROM licenses WHERE samiti_code = ? LIMIT 1");
                $chk->execute([$code]);
                $existing = $chk->fetch();
                if ($existing) {
                    $upd = $pdo->prepare("UPDATE licenses SET license_key=?, samiti_name=?, type=?, status=?, activated_at=?, expires_at=? WHERE samiti_code=?");
                    $upd->execute([$licKey, $samitiName, $licType, $status, $activatedAt, $licExpires, $code]);
                } else {
                    $ins = $pdo->prepare("INSERT INTO licenses (id, license_key, samiti_code, samiti_name, type, status, activated_at, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())");
                    $ins->execute([bin2hex(random_bytes(16)), $licKey, $code, $samitiName, $licType, $status, $activatedAt, $licExpires]);
                }
            } else {
                $pdo->prepare("UPDATE licenses SET status='revoked', license_key='' WHERE samiti_code=?")->execute([$code]);
            }

            jsonResponse(['result' => ['success' => true]]);
            break;

        case 'getAllRegistry':
            $stmt = $pdo->query("SELECT * FROM samiti_registry ORDER BY serial DESC");
            $rows = $stmt->fetchAll();
            jsonResponse(['result' => $rows]);
            break;

        // ===== SYNC TO GOOGLE SHEETS =====
        case 'syncToSheets':
            $sheetsUrl = trim($input['sheetsUrl'] ?? '');
            if (!$sheetsUrl) { jsonResponse(['error' => 'Google Sheets URL দেওয়া হয়নি'], 400); break; }
            
            $syncResults = [];
            $syncErrors = [];
            
            // Helper: POST data to Google Sheets
            $postToSheets = function($action, $data) use ($sheetsUrl) {
                $ch = curl_init($sheetsUrl);
                curl_setopt_array($ch, [
                    CURLOPT_POST => true,
                    CURLOPT_POSTFIELDS => json_encode(array_merge(['action' => $action], $data)),
                    CURLOPT_HTTPHEADER => ['Content-Type: text/plain'],
                    CURLOPT_RETURNTRANSFER => true,
                    CURLOPT_FOLLOWLOCATION => true,
                    CURLOPT_TIMEOUT => 60,
                    CURLOPT_SSL_VERIFYPEER => false,
                ]);
                $resp = curl_exec($ch);
                $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
                $curlErr = curl_error($ch);
                curl_close($ch);
                if ($curlErr) throw new Exception("cURL: $curlErr");
                $json = json_decode($resp, true);
                if (!$json) throw new Exception("Invalid JSON from Sheets (HTTP $httpCode)");
                if (isset($json['error'])) throw new Exception($json['error']);
                return $json['result'] ?? $json;
            };
            
            // 1. Members
            try {
                $members = $pdo->query("SELECT * FROM members")->fetchAll();
                $formatted = array_map('formatMember', $members);
                $postToSheets('syncMembers', ['members' => $formatted]);
                $syncResults[] = "members: " . count($formatted);
            } catch (Exception $e) { $syncErrors[] = "members: " . $e->getMessage(); }
            
            // 2. Groups
            try {
                $groups = $pdo->query("SELECT * FROM groups_table")->fetchAll();
                foreach ($groups as &$g) {
                    if (is_string($g['monthlyRates'])) {
                        $g['monthlyRates'] = json_decode($g['monthlyRates'], true) ?: [];
                    }
                }
                $postToSheets('syncGroups', ['groups' => $groups]);
                $syncResults[] = "groups: " . count($groups);
            } catch (Exception $e) { $syncErrors[] = "groups: " . $e->getMessage(); }
            
            // 3. Monthly Dues
            try {
                $dues = $pdo->query("SELECT * FROM monthly_dues")->fetchAll();
                $postToSheets('syncMonthlyDues', ['dues' => $dues]);
                $syncResults[] = "monthly_dues: " . count($dues);
            } catch (Exception $e) { $syncErrors[] = "monthly_dues: " . $e->getMessage(); }
            
            // 4. Annual Dues + payments
            try {
                $dues = $pdo->query("SELECT * FROM annual_dues")->fetchAll();
                foreach ($dues as &$d) {
                    $ps = $pdo->prepare("SELECT * FROM annual_due_payments WHERE dueId = ?");
                    $ps->execute([$d['id']]);
                    $d['payments'] = $ps->fetchAll();
                }
                $postToSheets('syncAnnualDues', ['dues' => $dues]);
                $syncResults[] = "annual_dues: " . count($dues);
            } catch (Exception $e) { $syncErrors[] = "annual_dues: " . $e->getMessage(); }
            
            // 5. Special Dues + payments
            try {
                $dues = $pdo->query("SELECT * FROM special_dues")->fetchAll();
                foreach ($dues as &$d) {
                    $ps = $pdo->prepare("SELECT * FROM special_due_payments WHERE dueId = ?");
                    $ps->execute([$d['id']]);
                    $d['payments'] = $ps->fetchAll();
                }
                $postToSheets('syncSpecialDues', ['dues' => $dues]);
                $syncResults[] = "special_dues: " . count($dues);
            } catch (Exception $e) { $syncErrors[] = "special_dues: " . $e->getMessage(); }
            
            // 6. Expenses
            try {
                $rows = $pdo->query("SELECT * FROM expenses")->fetchAll();
                $postToSheets('syncExpenses', ['expenses' => $rows]);
                $syncResults[] = "expenses: " . count($rows);
            } catch (Exception $e) { $syncErrors[] = "expenses: " . $e->getMessage(); }
            
            // 7. Investments + payments
            try {
                $invs = $pdo->query("SELECT * FROM investments")->fetchAll();
                foreach ($invs as &$inv) {
                    $ps = $pdo->prepare("SELECT * FROM investment_payments WHERE investmentId = ?");
                    $ps->execute([$inv['id']]);
                    $inv['payments'] = $ps->fetchAll();
                }
                $postToSheets('syncInvestments', ['investments' => $invs]);
                $syncResults[] = "investments: " . count($invs);
            } catch (Exception $e) { $syncErrors[] = "investments: " . $e->getMessage(); }
            
            // 8. Payment Records
            try {
                $rows = $pdo->query("SELECT * FROM payment_records")->fetchAll();
                $postToSheets('syncPaymentRecords', ['records' => $rows]);
                $syncResults[] = "payment_records: " . count($rows);
            } catch (Exception $e) { $syncErrors[] = "payment_records: " . $e->getMessage(); }

            // 8.1 Payment Requests
            try {
                $rows = $pdo->query("SELECT * FROM payment_requests")->fetchAll();
                $postToSheets('syncPaymentRequests', ['requests' => $rows]);
                $syncResults[] = "payment_requests: " . count($rows);
            } catch (Exception $e) { $syncErrors[] = "payment_requests: " . $e->getMessage(); }
            
            // 9. Notifications
            try {
                $rows = $pdo->query("SELECT * FROM notifications")->fetchAll();
                $postToSheets('syncNotifications', ['notifications' => $rows]);
                $syncResults[] = "notifications: " . count($rows);
            } catch (Exception $e) { $syncErrors[] = "notifications: " . $e->getMessage(); }
            
            // 10. Withdrawals
            try {
                $rows = $pdo->query("SELECT * FROM withdrawals")->fetchAll();
                $postToSheets('syncWithdrawals', ['withdrawals' => $rows]);
                $syncResults[] = "withdrawals: " . count($rows);
            } catch (Exception $e) { $syncErrors[] = "withdrawals: " . $e->getMessage(); }
            
            // 11. Special Due Definitions
            try {
                $rows = $pdo->query("SELECT * FROM special_due_definitions")->fetchAll();
                $postToSheets('syncSpecialDueDefinitions', ['definitions' => $rows]);
                $syncResults[] = "special_due_definitions: " . count($rows);
            } catch (Exception $e) { $syncErrors[] = "special_due_definitions: " . $e->getMessage(); }
            
            // 12. Bank Transactions
            try {
                $rows = $pdo->query("SELECT * FROM bank_transactions")->fetchAll();
                $postToSheets('syncBankTransactions', ['transactions' => $rows]);
                $syncResults[] = "bank_transactions: " . count($rows);
            } catch (Exception $e) { $syncErrors[] = "bank_transactions: " . $e->getMessage(); }
            
            jsonResponse(['result' => [
                'success' => empty($syncErrors),
                'synced' => $syncResults,
                'errors' => $syncErrors,
            ]]);
            break;

        // ===== AUTO-SYNC CONFIG =====
        case 'setAutoSync':
            $enabled = $input['enabled'] ?? false;
            $sheetsUrl = $input['sheetsUrl'] ?? '';
            // Store in a simple config table or file
            $pdo->exec("CREATE TABLE IF NOT EXISTS sync_config (
                config_key VARCHAR(100) PRIMARY KEY,
                config_value TEXT
            )");
            $stmt = $pdo->prepare("REPLACE INTO sync_config (config_key, config_value) VALUES (?, ?)");
            $stmt->execute(['auto_sync_enabled', $enabled ? '1' : '0']);
            $stmt->execute(['auto_sync_sheets_url', $sheetsUrl]);
            jsonResponse(['result' => ['success' => true]]);
            break;

        case 'getAutoSync':
            try {
                $stmt = $pdo->query("SELECT config_key, config_value FROM sync_config WHERE config_key IN ('auto_sync_enabled', 'auto_sync_sheets_url')");
                $rows = $stmt->fetchAll();
                $config = [];
                foreach ($rows as $r) $config[$r['config_key']] = $r['config_value'];
                jsonResponse(['result' => [
                    'enabled' => ($config['auto_sync_enabled'] ?? '0') === '1',
                    'sheetsUrl' => $config['auto_sync_sheets_url'] ?? '',
                ]]);
            } catch (Exception $e) {
                jsonResponse(['result' => ['enabled' => false, 'sheetsUrl' => '']]);
            }
            break;

        // ===== BANNERS =====
        case 'getBanners':
            $pdo->exec("CREATE TABLE IF NOT EXISTS `banners` (
                `serial` INT AUTO_INCREMENT,
                `id` VARCHAR(50) NOT NULL,
                `imageUrl` TEXT NOT NULL,
                `title` VARCHAR(300) DEFAULT '',
                `link` TEXT DEFAULT '',
                `order_num` INT DEFAULT 0,
                `active` TINYINT(1) DEFAULT 1,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_serial` (`serial`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
            $stmt = $pdo->query("SELECT * FROM banners ORDER BY order_num ASC, created_at DESC");
            $banners = $stmt->fetchAll();
            foreach ($banners as &$b) {
                $b['order'] = (int)$b['order_num'];
                $b['active'] = (bool)$b['active'];
                unset($b['order_num']);
            }
            jsonResponse(['result' => $banners]);
            break;

        case 'addBanner':
            $pdo->exec("CREATE TABLE IF NOT EXISTS `banners` (
                `serial` INT AUTO_INCREMENT,
                `id` VARCHAR(50) NOT NULL,
                `imageUrl` TEXT NOT NULL,
                `title` VARCHAR(300) DEFAULT '',
                `link` TEXT DEFAULT '',
                `order_num` INT DEFAULT 0,
                `active` TINYINT(1) DEFAULT 1,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_serial` (`serial`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
            $b = $input['banner'];
            $id = generateId();
            $stmt = $pdo->prepare("INSERT INTO banners (id, imageUrl, title, link, order_num, active) VALUES (?,?,?,?,?,?)");
            $stmt->execute([$id, $b['imageUrl'], $b['title'] ?? '', $b['link'] ?? '', $b['order'] ?? 0, $b['active'] ?? 1]);
            $b['id'] = $id;
            jsonResponse(['result' => $b]);
            break;

        case 'updateBanner':
            $pdo->exec("CREATE TABLE IF NOT EXISTS `banners` (
                `serial` INT AUTO_INCREMENT,
                `id` VARCHAR(50) NOT NULL,
                `imageUrl` TEXT NOT NULL,
                `title` VARCHAR(300) DEFAULT '',
                `link` TEXT DEFAULT '',
                `order_num` INT DEFAULT 0,
                `active` TINYINT(1) DEFAULT 1,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_serial` (`serial`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
            $id = $input['id'];
            $updates = $input['updates'] ?? [];
            $sets = [];
            $vals = [];
            $fieldMap = ['imageUrl' => 'imageUrl', 'title' => 'title', 'link' => 'link', 'order' => 'order_num', 'active' => 'active'];
            foreach ($updates as $key => $val) {
                if (isset($fieldMap[$key])) {
                    $sets[] = "{$fieldMap[$key]} = ?";
                    $vals[] = $val;
                }
            }
            if (!empty($sets)) {
                $vals[] = $id;
                $pdo->prepare("UPDATE banners SET " . implode(', ', $sets) . " WHERE id = ?")->execute($vals);
            }
            jsonResponse(['result' => ['success' => true]]);
            break;

        case 'deleteBanner':
            $pdo->exec("CREATE TABLE IF NOT EXISTS `banners` (
                `serial` INT AUTO_INCREMENT,
                `id` VARCHAR(50) NOT NULL,
                `imageUrl` TEXT NOT NULL,
                `title` VARCHAR(300) DEFAULT '',
                `link` TEXT DEFAULT '',
                `order_num` INT DEFAULT 0,
                `active` TINYINT(1) DEFAULT 1,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_serial` (`serial`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
            $pdo->prepare("DELETE FROM banners WHERE id = ?")->execute([$input['id']]);
            jsonResponse(['result' => ['success' => true]]);
            break;

        // ===== PUSH SUBSCRIPTIONS =====
        case 'subscribePush':
            $pdo->exec("CREATE TABLE IF NOT EXISTS `push_subscriptions` (
                `serial` INT AUTO_INCREMENT,
                `id` VARCHAR(50) NOT NULL,
                `samiti_code` VARCHAR(50) NOT NULL,
                `member_id` VARCHAR(50) NOT NULL,
                `endpoint` TEXT NOT NULL,
                `p256dh` TEXT NOT NULL,
                `auth` TEXT NOT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_serial` (`serial`),
                UNIQUE KEY `uk_sub` (`samiti_code`, `member_id`, `endpoint`(500))
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

            $sub = $input;
            $samitiCode = $sub['samiti_code'] ?? '';
            $memberId = $sub['member_id'] ?? '';
            $endpoint = $sub['endpoint'] ?? '';
            $p256dh = $sub['p256dh'] ?? '';
            $authKey = $sub['auth'] ?? '';

            if (!$samitiCode || !$memberId || !$endpoint || !$p256dh || !$authKey) {
                jsonResponse(['error' => 'সব ফিল্ড আবশ্যক'], 400);
            }

            // Upsert
            $stmt = $pdo->prepare("SELECT id FROM push_subscriptions WHERE samiti_code = ? AND member_id = ? AND endpoint = ? LIMIT 1");
            $stmt->execute([$samitiCode, $memberId, $endpoint]);
            $existingId = $stmt->fetchColumn();

            if ($existingId) {
                $pdo->prepare("UPDATE push_subscriptions SET p256dh = ?, auth = ? WHERE id = ?")->execute([$p256dh, $authKey, $existingId]);
            } else {
                $id = generateId();
                $pdo->prepare("INSERT INTO push_subscriptions (id, samiti_code, member_id, endpoint, p256dh, auth) VALUES (?,?,?,?,?,?)")
                    ->execute([$id, $samitiCode, $memberId, $endpoint, $p256dh, $authKey]);
            }
            jsonResponse(['result' => ['success' => true]]);
            break;

        case 'unsubscribePush':
            $pdo->exec("CREATE TABLE IF NOT EXISTS `push_subscriptions` (
                `serial` INT AUTO_INCREMENT,
                `id` VARCHAR(50) NOT NULL,
                `samiti_code` VARCHAR(50) NOT NULL,
                `member_id` VARCHAR(50) NOT NULL,
                `endpoint` TEXT NOT NULL,
                `p256dh` TEXT NOT NULL,
                `auth` TEXT NOT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_serial` (`serial`),
                UNIQUE KEY `uk_sub` (`samiti_code`, `member_id`, `endpoint`(500))
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
            $pdo->prepare("DELETE FROM push_subscriptions WHERE samiti_code = ? AND member_id = ?")
                ->execute([$input['samiti_code'] ?? '', $input['member_id'] ?? '']);
            jsonResponse(['result' => ['success' => true]]);
            break;

        case 'getPushSubscriptions':
            $pdo->exec("CREATE TABLE IF NOT EXISTS `push_subscriptions` (
                `serial` INT AUTO_INCREMENT,
                `id` VARCHAR(50) NOT NULL,
                `samiti_code` VARCHAR(50) NOT NULL,
                `member_id` VARCHAR(50) NOT NULL,
                `endpoint` TEXT NOT NULL,
                `p256dh` TEXT NOT NULL,
                `auth` TEXT NOT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_serial` (`serial`),
                UNIQUE KEY `uk_sub` (`samiti_code`, `member_id`, `endpoint`(500))
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

            $samitiCode = $input['samiti_code'] ?? '';
            $targetIds = $input['target_member_ids'] ?? [];

            if (!empty($targetIds)) {
                $placeholders = implode(',', array_fill(0, count($targetIds), '?'));
                $stmt = $pdo->prepare("SELECT * FROM push_subscriptions WHERE samiti_code = ? AND member_id IN ($placeholders)");
                $stmt->execute(array_merge([$samitiCode], $targetIds));
            } else {
                $stmt = $pdo->prepare("SELECT * FROM push_subscriptions WHERE samiti_code = ?");
                $stmt->execute([$samitiCode]);
            }
            jsonResponse(['result' => $stmt->fetchAll()]);
            break;

        case 'sendPush':
            $samitiCode = $input['samiti_code'] ?? '';
            $title = $input['title'] ?? '';
            $body = $input['body'] ?? '';
            $url = $input['url'] ?? '/notifications';
            $targetIds = $input['target_member_ids'] ?? [];

            if (!$samitiCode || !$title) {
                jsonResponse(['error' => 'samiti_code ও title আবশ্যক'], 400);
            }

            // Self-heal table
            $pdo->exec("CREATE TABLE IF NOT EXISTS `push_subscriptions` (
                `serial` INT AUTO_INCREMENT,
                `id` VARCHAR(50) NOT NULL,
                `samiti_code` VARCHAR(50) NOT NULL,
                `member_id` VARCHAR(50) NOT NULL,
                `endpoint` TEXT NOT NULL,
                `p256dh` TEXT NOT NULL,
                `auth` TEXT NOT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_serial` (`serial`),
                UNIQUE KEY `uk_sub` (`samiti_code`, `member_id`, `endpoint`(500))
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

            if (!empty($targetIds)) {
                $placeholders = implode(',', array_fill(0, count($targetIds), '?'));
                $stmt = $pdo->prepare("SELECT * FROM push_subscriptions WHERE samiti_code = ? AND member_id IN ($placeholders)");
                $stmt->execute(array_merge([$samitiCode], $targetIds));
            } else {
                $stmt = $pdo->prepare("SELECT * FROM push_subscriptions WHERE samiti_code = ?");
                $stmt->execute([$samitiCode]);
            }
            $subs = $stmt->fetchAll();

            if (empty($subs)) {
                jsonResponse(['result' => ['sent' => 0, 'failed' => 0, 'message' => 'কোনো সাবস্ক্রিপশন নেই']]);
            }

            $payloadJson = json_encode([
                'title' => "📢 $title",
                'body' => $body,
                'url' => $url,
                'tag' => 'samiti-' . time(),
            ]);

            $sent = 0;
            $failed = 0;
            $staleIds = [];

            // ===== web-push-php লাইব্রেরি ব্যবহার (সঠিক VAPID সাইনিং + এনক্রিপশন) =====
            if (class_exists('Minishlink\\WebPush\\WebPush')) {
                $vapidAuth = [
                    'VAPID' => [
                        'subject' => defined('VAPID_SUBJECT') ? VAPID_SUBJECT : 'mailto:admin@example.com',
                        'publicKey' => defined('VAPID_PUBLIC_KEY') ? VAPID_PUBLIC_KEY : '',
                        'privateKey' => defined('VAPID_PRIVATE_KEY') ? VAPID_PRIVATE_KEY : '',
                    ],
                ];
                $webPush = new \Minishlink\WebPush\WebPush($vapidAuth);
                $webPush->setReuseVAPIDHeaders(true);
                $webPush->setAutomaticPadding(false);

                foreach ($subs as $sub) {
                    $subscription = \Minishlink\WebPush\Subscription::create([
                        'endpoint' => $sub['endpoint'],
                        'publicKey' => $sub['p256dh'],
                        'authToken' => $sub['auth'],
                    ]);
                    $webPush->queueNotification($subscription, $payloadJson);
                }

                foreach ($webPush->flush() as $report) {
                    if ($report->isSuccess()) {
                        $sent++;
                    } else {
                        $failed++;
                        $endpoint = $report->getEndpoint();
                        $statusCode = $report->getResponse() ? $report->getResponse()->getStatusCode() : 0;
                        if ($statusCode == 404 || $statusCode == 410) {
                            // ম্যাচিং সাবস্ক্রিপশন ID খুঁজে stale হিসেবে মার্ক করো
                            foreach ($subs as $s) {
                                if ($s['endpoint'] === $endpoint) {
                                    $staleIds[] = $s['id'];
                                    break;
                                }
                            }
                        }
                    }
                }
            } else {
                // ===== ফলব্যাক: লাইব্রেরি ছাড়া সিম্পল POST (সীমিত সাপোর্ট) =====
                // দ্রষ্টব্য: এটি শুধু কিছু push service-এ কাজ করতে পারে
                foreach ($subs as $sub) {
                    $ch = curl_init($sub['endpoint']);
                    curl_setopt_array($ch, [
                        CURLOPT_POST => true,
                        CURLOPT_POSTFIELDS => $payloadJson,
                        CURLOPT_HTTPHEADER => [
                            'Content-Type: application/json',
                            'TTL: 86400',
                        ],
                        CURLOPT_RETURNTRANSFER => true,
                        CURLOPT_TIMEOUT => 10,
                        CURLOPT_SSL_VERIFYPEER => false,
                    ]);
                    curl_exec($ch);
                    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
                    curl_close($ch);

                    if ($httpCode >= 200 && $httpCode < 300) {
                        $sent++;
                    } elseif ($httpCode == 404 || $httpCode == 410) {
                        $staleIds[] = $sub['id'];
                        $failed++;
                    } else {
                        $failed++;
                    }
                }
            }

            // Stale সাবস্ক্রিপশন ক্লিন
            if (!empty($staleIds)) {
                $placeholders = implode(',', array_fill(0, count($staleIds), '?'));
                $pdo->prepare("DELETE FROM push_subscriptions WHERE id IN ($placeholders)")->execute($staleIds);
            }

            $libUsed = class_exists('Minishlink\\WebPush\\WebPush') ? 'web-push-php' : 'fallback-curl';
            jsonResponse(['result' => ['sent' => $sent, 'failed' => $failed, 'cleaned' => count($staleIds), 'method' => $libUsed]]);
            break;

        // ===== AUTO REMINDER CONFIG =====
        case 'getAutoReminderConfig':
            $pdo->exec("CREATE TABLE IF NOT EXISTS `reminder_config` (
                `id` INT PRIMARY KEY DEFAULT 1,
                `enabled` TINYINT(1) DEFAULT 0,
                `day_of_month` INT DEFAULT 1,
                `custom_message` TEXT DEFAULT '',
                `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
            $stmt = $pdo->query("SELECT * FROM reminder_config WHERE id = 1");
            $config = $stmt->fetch();
            if (!$config) {
                $pdo->exec("INSERT INTO reminder_config (id, enabled, day_of_month, custom_message) VALUES (1, 0, 1, '')");
                $config = ['id' => 1, 'enabled' => 0, 'day_of_month' => 1, 'custom_message' => ''];
            }
            $config['enabled'] = (bool)$config['enabled'];
            $config['day_of_month'] = (int)$config['day_of_month'];
            jsonResponse(['result' => $config]);
            break;

        case 'setAutoReminderConfig':
            $pdo->exec("CREATE TABLE IF NOT EXISTS `reminder_config` (
                `id` INT PRIMARY KEY DEFAULT 1,
                `enabled` TINYINT(1) DEFAULT 0,
                `day_of_month` INT DEFAULT 1,
                `custom_message` TEXT DEFAULT '',
                `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
            $enabled = $input['enabled'] ?? false;
            $dayOfMonth = max(1, min(28, (int)($input['day_of_month'] ?? 1)));
            $customMessage = $input['custom_message'] ?? '';
            $pdo->prepare("REPLACE INTO reminder_config (id, enabled, day_of_month, custom_message) VALUES (1, ?, ?, ?)")
                ->execute([$enabled ? 1 : 0, $dayOfMonth, $customMessage]);
            jsonResponse(['result' => ['success' => true]]);
            break;

        case 'sendTestReminder':
            // টেস্ট রিমাইন্ডার — লগইনকৃত ইউজারকে একটি টেস্ট পুশ + notifications টেবিলে সেভ
            $samitiCode = $input['samiti_code'] ?? '';
            $memberId = $input['member_id'] ?? '';
            if (!$samitiCode || !$memberId) {
                jsonResponse(['error' => 'samiti_code ও member_id আবশ্যক'], 400);
            }

            $testTitle = '🔔 টেস্ট রিমাইন্ডার';
            $testBody = "এটি একটি টেস্ট মেসেজ।\nমাসিক অটো রিমাইন্ডার সিস্টেম সক্রিয় আছে ✅";

            // ১. notifications টেবিলে সেভ করো
            $notifId = generateId();
            try {
                $pdo->prepare("INSERT INTO notifications (id, title, message, target, createdBy, createdByName, createdAt, readBy, dismissedBy) VALUES (?,?,?,?,?,?,?,?,?)")
                    ->execute([$notifId, $testTitle, $testBody, 'all', 'system', 'অটো রিমাইন্ডার', date('Y-m-d H:i:s'), '', '']);
            } catch (Exception $e) {
                // টেবিল না থাকলে ইগনোর
            }

            // ২. পুশ পাঠাও
            $testPayload = json_encode([
                'title' => $testTitle,
                'body' => $testBody,
                'url' => '/notifications',
                'tag' => 'test-reminder-' . time(),
            ]);
            $pdo->exec("CREATE TABLE IF NOT EXISTS `push_subscriptions` (
                `serial` INT AUTO_INCREMENT,
                `id` VARCHAR(50) NOT NULL,
                `samiti_code` VARCHAR(50) NOT NULL,
                `member_id` VARCHAR(50) NOT NULL,
                `endpoint` TEXT NOT NULL,
                `p256dh` TEXT NOT NULL,
                `auth` TEXT NOT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_serial` (`serial`),
                UNIQUE KEY `uk_sub` (`samiti_code`, `member_id`, `endpoint`(500))
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
            $stmt = $pdo->prepare("SELECT * FROM push_subscriptions WHERE samiti_code = ? AND member_id = ?");
            $stmt->execute([$samitiCode, $memberId]);
            $testSubs = $stmt->fetchAll();
            $testSent = 0;
            if (!empty($testSubs) && class_exists('Minishlink\\WebPush\\WebPush')) {
                $vapidAuth = [
                    'VAPID' => [
                        'subject' => defined('VAPID_SUBJECT') ? VAPID_SUBJECT : 'mailto:admin@example.com',
                        'publicKey' => defined('VAPID_PUBLIC_KEY') ? VAPID_PUBLIC_KEY : '',
                        'privateKey' => defined('VAPID_PRIVATE_KEY') ? VAPID_PRIVATE_KEY : '',
                    ],
                ];
                $wp = new \Minishlink\WebPush\WebPush($vapidAuth);
                $wp->setReuseVAPIDHeaders(true);
                $wp->setAutomaticPadding(false);
                foreach ($testSubs as $sub) {
                    $subscription = \Minishlink\WebPush\Subscription::create([
                        'endpoint' => $sub['endpoint'],
                        'publicKey' => $sub['p256dh'],
                        'authToken' => $sub['auth'],
                    ]);
                    $wp->queueNotification($subscription, $testPayload);
                }
                foreach ($wp->flush() as $report) {
                    if ($report->isSuccess()) $testSent++;
                }
            }
            jsonResponse(['result' => ['sent' => $testSent, 'total_subs' => count($testSubs), 'notification_saved' => true]]);
            break;

        // ===== PUSH SETUP DIAGNOSTIC =====
        case 'checkPushSetup':
            $checks = [];

            // 1. VAPID keys configured?
            $checks['vapid_public_key'] = defined('VAPID_PUBLIC_KEY') && !empty(VAPID_PUBLIC_KEY);
            $checks['vapid_private_key'] = defined('VAPID_PRIVATE_KEY') && !empty(VAPID_PRIVATE_KEY);
            $checks['vapid_subject'] = defined('VAPID_SUBJECT') && !empty(VAPID_SUBJECT);
            $checks['vapid_public_key_preview'] = defined('VAPID_PUBLIC_KEY') ? substr(VAPID_PUBLIC_KEY, 0, 20) . '...' : 'NOT SET';

            // 2. Keys match frontend?
            $frontendKey = 'BOpeIsLFNyUkjTZ-rXnmz6hAuQMefqhxPSSVl5JEVPU4zxj6ss2fKJjA9HMCIbRo3sLWT0Ma1kaXw5ZMxBpe1Us';
            $checks['vapid_keys_match_frontend'] = defined('VAPID_PUBLIC_KEY') && VAPID_PUBLIC_KEY === $frontendKey;

            // 3. Composer autoload exists?
            $checks['composer_autoload_exists'] = file_exists(__DIR__ . '/vendor/autoload.php');

            // 4. web-push library loaded?
            $checks['webpush_class_exists'] = class_exists('Minishlink\\WebPush\\WebPush');

            // 5. push_subscriptions table & count
            $subCount = 0;
            try {
                $samitiCode = $input['samiti_code'] ?? '';
                if ($samitiCode) {
                    $stmt = $pdo->prepare("SELECT COUNT(*) FROM push_subscriptions WHERE samiti_code = ?");
                    $stmt->execute([$samitiCode]);
                } else {
                    $stmt = $pdo->query("SELECT COUNT(*) FROM push_subscriptions");
                }
                $subCount = (int)$stmt->fetchColumn();
                $checks['push_table_exists'] = true;
            } catch (Exception $e) {
                $checks['push_table_exists'] = false;
            }
            $checks['total_subscriptions'] = $subCount;

            // 6. PHP version
            $checks['php_version'] = PHP_VERSION;

            // 7. curl extension
            $checks['curl_enabled'] = function_exists('curl_init');

            // 8. gmp/bcmath for web-push
            $checks['gmp_extension'] = extension_loaded('gmp');
            $checks['mbstring_extension'] = extension_loaded('mbstring');
            $checks['openssl_extension'] = extension_loaded('openssl');

            // Overall status
            $allOk = $checks['vapid_public_key'] && $checks['vapid_private_key'] && $checks['vapid_subject']
                && $checks['vapid_keys_match_frontend'] && $checks['composer_autoload_exists']
                && $checks['webpush_class_exists'] && $checks['push_table_exists'] && $checks['curl_enabled'];

            $checks['overall_status'] = $allOk ? '✅ সব ঠিক আছে' : '❌ সমস্যা পাওয়া গেছে';

            jsonResponse(['result' => $checks]);
            break;

        default:
            jsonResponse(['error' => "অজানা action: $action"], 400);
    }
} catch (Exception $e) {
    jsonResponse(['error' => $e->getMessage()], 500);
}

// ===== Helper: Format member from DB row =====
function formatMember($row) {
    if (!$row) return null;
    $row['group'] = $row['group_name'] ?? '';
    $row['active'] = (bool)($row['active'] ?? true);
    $row['shares'] = (int)($row['shares'] ?? 1);
    $row['addFee'] = (float)($row['addFee'] ?? 0);
    $row['nominee'] = [
        'name' => $row['nominee_name'] ?? '',
        'phone' => $row['nominee_phone'] ?? '',
        'nidCard' => $row['nominee_nidCard'] ?? '',
        'relationship' => $row['nominee_relationship'] ?? '',
    ];
    unset($row['nominee_name'], $row['nominee_phone'], $row['nominee_nidCard'], $row['nominee_relationship'], $row['group_name'], $row['created_at'], $row['updated_at']);
    return $row;
}
