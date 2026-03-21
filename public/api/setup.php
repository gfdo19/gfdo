<?php
/**
 * One-Click Database Setup
 * =========================
 * ব্রাউজারে yoursite.com/api/setup.php লিখলেই সব টেবিল অটো তৈরি হবে
 * সেটআপের পর এই ফাইলটি ডিলিট করুন বা রিনেম করুন
 */
require_once __DIR__ . '/config.php';

$pdo = getDB();

$tables = [
    // Members table
    "CREATE TABLE IF NOT EXISTS `members` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `memberId` VARCHAR(50) DEFAULT '',
        `name` VARCHAR(200) NOT NULL,
        `phone` VARCHAR(20) DEFAULT '',
        `email` VARCHAR(200) DEFAULT '',
        `photo` TEXT DEFAULT '',
        `nidCard` TEXT DEFAULT '',
        `dateOfBirth` VARCHAR(20) DEFAULT '',
        `group_name` VARCHAR(200) DEFAULT '',
        `memberGroup` VARCHAR(200) DEFAULT '',
        `assignedAdmin` VARCHAR(200) DEFAULT '',
        `designation` VARCHAR(100) DEFAULT '',
        `shares` INT DEFAULT 1,
        `nominee_name` VARCHAR(200) DEFAULT '',
        `nominee_phone` VARCHAR(20) DEFAULT '',
        `nominee_nidCard` TEXT DEFAULT '',
        `nominee_relationship` VARCHAR(100) DEFAULT '',
        `nomineeNidUrl` TEXT DEFAULT '',
        `username` VARCHAR(100) NOT NULL,
        `password` VARCHAR(200) NOT NULL,
        `role` ENUM('administrator','admin','member') DEFAULT 'member',
        `avatar` TEXT DEFAULT '',
        `joinDate` VARCHAR(20) DEFAULT '',
        `active` TINYINT(1) DEFAULT 1,
        `memberStatus` ENUM('active','inactive','leave') DEFAULT 'active',
        `agreementPaper` TEXT DEFAULT '',
        `addFee` DECIMAL(12,2) DEFAULT 0,
        `addFeeReceipt` VARCHAR(100) DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`),
        INDEX `idx_username` (`username`),
        INDEX `idx_role` (`role`),
        INDEX `idx_group` (`group_name`),
        INDEX `idx_assignedAdmin` (`assignedAdmin`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Monthly dues
    "CREATE TABLE IF NOT EXISTS `monthly_dues` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `memberId` VARCHAR(50) NOT NULL,
        `month` VARCHAR(50) NOT NULL,
        `amount` DECIMAL(12,2) DEFAULT 0,
        `status` ENUM('paid','unpaid','pending') DEFAULT 'unpaid',
        `paidDate` VARCHAR(20) DEFAULT '',
        `receiver` VARCHAR(200) DEFAULT '',
        `receiptUrl` TEXT DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`),
        INDEX `idx_memberId` (`memberId`),
        INDEX `idx_month` (`month`),
        FOREIGN KEY (`memberId`) REFERENCES `members`(`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Annual dues
    "CREATE TABLE IF NOT EXISTS `annual_dues` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `memberId` VARCHAR(50) NOT NULL,
        `year` VARCHAR(10) NOT NULL,
        `totalAmount` DECIMAL(12,2) DEFAULT 0,
        `amount` DECIMAL(12,2) DEFAULT 0,
        `status` ENUM('paid','unpaid','pending','partial') DEFAULT 'unpaid',
        `paidDate` VARCHAR(20) DEFAULT '',
        `receiver` VARCHAR(200) DEFAULT '',
        `receiptUrl` TEXT DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`),
        INDEX `idx_memberId` (`memberId`),
        FOREIGN KEY (`memberId`) REFERENCES `members`(`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Annual due payments (installments)
    "CREATE TABLE IF NOT EXISTS `annual_due_payments` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `dueId` VARCHAR(50) NOT NULL,
        `amount` DECIMAL(12,2) DEFAULT 0,
        `paidDate` VARCHAR(20) DEFAULT '',
        `receiver` VARCHAR(200) DEFAULT '',
        `receiptNumber` VARCHAR(100) DEFAULT '',
        `receiptUrl` TEXT DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`),
        FOREIGN KEY (`dueId`) REFERENCES `annual_dues`(`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Special dues
    "CREATE TABLE IF NOT EXISTS `special_dues` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `memberId` VARCHAR(50) NOT NULL,
        `title` VARCHAR(200) NOT NULL,
        `totalAmount` DECIMAL(12,2) DEFAULT 0,
        `amount` DECIMAL(12,2) DEFAULT 0,
        `status` ENUM('paid','unpaid','pending','partial') DEFAULT 'unpaid',
        `paidDate` VARCHAR(20) DEFAULT '',
        `receiver` VARCHAR(200) DEFAULT '',
        `receiptUrl` TEXT DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`),
        INDEX `idx_memberId` (`memberId`),
        FOREIGN KEY (`memberId`) REFERENCES `members`(`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Special due payments
    "CREATE TABLE IF NOT EXISTS `special_due_payments` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `dueId` VARCHAR(50) NOT NULL,
        `amount` DECIMAL(12,2) DEFAULT 0,
        `paidDate` VARCHAR(20) DEFAULT '',
        `receiver` VARCHAR(200) DEFAULT '',
        `receiptNumber` VARCHAR(100) DEFAULT '',
        `receiptUrl` TEXT DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`),
        FOREIGN KEY (`dueId`) REFERENCES `special_dues`(`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Special due definitions
    "CREATE TABLE IF NOT EXISTS `special_due_definitions` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `title` VARCHAR(200) NOT NULL,
        `amount` DECIMAL(12,2) DEFAULT 0,
        `description` TEXT DEFAULT '',
        `createdAt` VARCHAR(30) DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Expenses
    "CREATE TABLE IF NOT EXISTS `expenses` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `description` TEXT NOT NULL,
        `amount` DECIMAL(12,2) DEFAULT 0,
        `date` VARCHAR(20) DEFAULT '',
        `category` VARCHAR(100) DEFAULT '',
        `approvedBy` VARCHAR(200) DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Investments
    "CREATE TABLE IF NOT EXISTS `investments` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `description` TEXT NOT NULL,
        `amount` DECIMAL(12,2) DEFAULT 0,
        `date` VARCHAR(20) DEFAULT '',
        `type` VARCHAR(100) DEFAULT '',
        `status` ENUM('active','completed','cancelled') DEFAULT 'active',
        `recipientName` VARCHAR(200) DEFAULT '',
        `recipientPhone` VARCHAR(20) DEFAULT '',
        `recipientAddress` TEXT DEFAULT '',
        `recipientNidUrl` TEXT DEFAULT '',
        `agreementUrl` TEXT DEFAULT '',
        `totalInstallments` INT DEFAULT 0,
        `installmentAmount` DECIMAL(12,2) DEFAULT 0,
        `returnAmount` DECIMAL(12,2) DEFAULT 0,
        `returnDate` VARCHAR(20) DEFAULT '',
        `profitAmount` DECIMAL(12,2) DEFAULT 0,
        `lossAmount` DECIMAL(12,2) DEFAULT 0,
        `totalPaid` DECIMAL(12,2) DEFAULT 0,
        `approvedBy` VARCHAR(200) DEFAULT '',
        `adminId` VARCHAR(50) DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Investment payments
    "CREATE TABLE IF NOT EXISTS `investment_payments` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `investmentId` VARCHAR(50) NOT NULL,
        `amount` DECIMAL(12,2) DEFAULT 0,
        `paidDate` VARCHAR(20) DEFAULT '',
        `receiptUrl` TEXT DEFAULT '',
        `note` TEXT DEFAULT '',
        `type` ENUM('installment','return') DEFAULT 'installment',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`),
        FOREIGN KEY (`investmentId`) REFERENCES `investments`(`id`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Groups
    "CREATE TABLE IF NOT EXISTS `groups_table` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `name` VARCHAR(200) NOT NULL,
        `startDate` VARCHAR(20) DEFAULT '',
        `description` TEXT DEFAULT '',
        `annualDueAmount` DECIMAL(12,2) DEFAULT 0,
        `monthlyRates` JSON DEFAULT NULL,
        `createdAt` VARCHAR(30) DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Notifications
    "CREATE TABLE IF NOT EXISTS `notifications` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `title` VARCHAR(300) NOT NULL,
        `message` TEXT NOT NULL,
        `target` VARCHAR(50) DEFAULT 'all',
        `createdBy` VARCHAR(50) DEFAULT '',
        `createdByName` VARCHAR(200) DEFAULT '',
        `createdAt` VARCHAR(30) DEFAULT '',
        `readBy` TEXT DEFAULT '',
        `dismissedBy` TEXT DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Payment records
    "CREATE TABLE IF NOT EXISTS `payment_records` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `memberId` VARCHAR(50) NOT NULL,
        `memberName` VARCHAR(200) DEFAULT '',
        `monthFrom` VARCHAR(50) DEFAULT '',
        `monthTo` VARCHAR(50) DEFAULT '',
        `monthCount` INT DEFAULT 0,
        `monthlyAmount` DECIMAL(12,2) DEFAULT 0,
        `perMonthAmount` DECIMAL(12,2) DEFAULT 0,
        `annualAmount` DECIMAL(12,2) DEFAULT 0,
        `specialAmounts` JSON DEFAULT NULL,
        `grandTotal` DECIMAL(12,2) DEFAULT 0,
        `receiptNumber` VARCHAR(100) DEFAULT '',
        `receiptUrl` TEXT DEFAULT '',
        `receiver` VARCHAR(200) DEFAULT '',
        `paidDate` VARCHAR(20) DEFAULT '',
        `createdAt` VARCHAR(30) DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`),
        INDEX `idx_memberId` (`memberId`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Payment requests
    "CREATE TABLE IF NOT EXISTS `payment_requests` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `memberId` VARCHAR(50) NOT NULL,
        `memberName` VARCHAR(200) DEFAULT '',
        `assignedAdmin` VARCHAR(200) DEFAULT '',
        `monthFrom` VARCHAR(50) DEFAULT '',
        `monthTo` VARCHAR(50) DEFAULT '',
        `monthCount` INT DEFAULT 0,
        `monthlyAmount` DECIMAL(12,2) DEFAULT 0,
        `perMonthAmount` DECIMAL(12,2) DEFAULT 0,
        `annualAmount` DECIMAL(12,2) DEFAULT 0,
        `grandTotal` DECIMAL(12,2) DEFAULT 0,
        `paymentMethod` VARCHAR(20) DEFAULT 'cash',
        `paymentProofUrl` TEXT DEFAULT '',
        `status` ENUM('pending','approved','rejected') DEFAULT 'pending',
        `adminNote` TEXT DEFAULT '',
        `createdAt` VARCHAR(30) DEFAULT '',
        `reviewedAt` VARCHAR(30) DEFAULT '',
        `reviewedBy` VARCHAR(200) DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`),
        INDEX `idx_memberId` (`memberId`),
        INDEX `idx_status` (`status`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Bank transactions
    "CREATE TABLE IF NOT EXISTS `bank_transactions` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `type` VARCHAR(20) DEFAULT '',
        `amount` DECIMAL(12,2) DEFAULT 0,
        `date` VARCHAR(20) DEFAULT '',
        `description` TEXT DEFAULT '',
        `receiptUrl` TEXT DEFAULT '',
        `bankName` VARCHAR(200) DEFAULT '',
        `accountInfo` VARCHAR(200) DEFAULT '',
        `recordedBy` VARCHAR(200) DEFAULT '',
        `adminId` VARCHAR(50) DEFAULT '',
        `status` VARCHAR(20) DEFAULT 'pending',
        `createdAt` VARCHAR(30) DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Withdrawals
    "CREATE TABLE IF NOT EXISTS `withdrawals` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `memberId` VARCHAR(50) NOT NULL,
        `amount` DECIMAL(12,2) DEFAULT 0,
        `totalDeposited` DECIMAL(12,2) DEFAULT 0,
        `adminId` VARCHAR(50) DEFAULT '',
        `adminName` VARCHAR(200) DEFAULT '',
        `applicationUrl` TEXT DEFAULT '',
        `note` TEXT DEFAULT '',
        `date` VARCHAR(20) DEFAULT '',
        `createdAt` VARCHAR(30) DEFAULT '',
        `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`),
        INDEX `idx_memberId` (`memberId`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // SMS settings
    "CREATE TABLE IF NOT EXISTS `sms_settings` (
        `id` INT PRIMARY KEY DEFAULT 1,
        `config` JSON DEFAULT NULL,
        `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // App settings
    "CREATE TABLE IF NOT EXISTS `app_settings` (
        `id` INT PRIMARY KEY DEFAULT 1,
        `monthlyAmount` DECIMAL(12,2) DEFAULT 0,
        `orgName` VARCHAR(300) DEFAULT '',
        `orgDescription` TEXT DEFAULT '',
        `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Samiti Registry (Mother Sheet)
    "CREATE TABLE IF NOT EXISTS `samiti_registry` (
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
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Licenses table
    "CREATE TABLE IF NOT EXISTS `licenses` (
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
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Banners
    "CREATE TABLE IF NOT EXISTS `banners` (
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
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",

    // Push Subscriptions
    "CREATE TABLE IF NOT EXISTS `push_subscriptions` (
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
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
];

$results = [];
$success = true;

foreach ($tables as $sql) {
    try {
        $pdo->exec($sql);
        preg_match('/`(\w+)`/', $sql, $m);
        $results[] = "✅ {$m[1]} টেবিল তৈরি হয়েছে";
    } catch (PDOException $e) {
        $results[] = "❌ ত্রুটি: " . $e->getMessage();
        $success = false;
    }
}

// Insert default settings if empty
try {
    $stmt = $pdo->query("SELECT COUNT(*) FROM app_settings");
    if ($stmt->fetchColumn() == 0) {
        $pdo->exec("INSERT INTO app_settings (id, monthlyAmount, orgName) VALUES (1, 0, '')");
        $results[] = "✅ ডিফল্ট সেটিংস যোগ হয়েছে";
    }
} catch (PDOException $e) {
    $results[] = "⚠️ সেটিংস: " . $e->getMessage();
}

// === মাইগ্রেশন: বিদ্যমান টেবিলে serial কলাম যোগ ===
$serialTables = [
    'members', 'monthly_dues', 'annual_dues', 'annual_due_payments',
    'special_dues', 'special_due_payments', 'special_due_definitions',
    'expenses', 'investments', 'investment_payments', 'groups_table',
    'notifications', 'payment_records', 'payment_requests',
    'bank_transactions', 'withdrawals', 'samiti_registry', 'licenses'
];

foreach ($serialTables as $tbl) {
    try {
        // serial কলাম আছে কিনা চেক
        $cols = $pdo->query("SHOW COLUMNS FROM `$tbl` LIKE 'serial'")->fetchAll();
        if (empty($cols)) {
            $pdo->exec("ALTER TABLE `$tbl` ADD COLUMN `serial` INT AUTO_INCREMENT UNIQUE FIRST");
            $results[] = "✅ {$tbl} → serial কলাম যোগ হয়েছে";
        }
    } catch (PDOException $e) {
        // টেবিল না থাকলে বা অন্য এরর হলে স্কিপ
        $results[] = "⚠️ {$tbl} serial: " . $e->getMessage();
    }
}

?>
<!DOCTYPE html>
<html lang="bn">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ডাটাবেস সেটআপ</title>
    <style>
        body { font-family: 'Hind Siliguri', sans-serif; max-width: 600px; margin: 40px auto; padding: 20px; background: #f0fdf4; }
        .card { background: white; border-radius: 12px; padding: 24px; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
        h1 { color: #166534; font-size: 20px; }
        .result { padding: 8px 12px; margin: 4px 0; border-radius: 8px; font-size: 14px; }
        .success { background: #dcfce7; color: #166534; }
        .error { background: #fef2f2; color: #991b1b; }
        .warning { background: #fffbeb; color: #92400e; font-weight: bold; padding: 12px; margin-top: 16px; border-radius: 8px; }
    </style>
</head>
<body>
    <div class="card">
        <h1><?= $success ? '✅ সেটআপ সম্পন্ন!' : '⚠️ কিছু সমস্যা হয়েছে' ?></h1>
        <?php foreach ($results as $r): ?>
            <div class="result <?= str_starts_with($r, '✅') ? 'success' : 'error' ?>"><?= $r ?></div>
        <?php endforeach; ?>
        <div class="warning">⚠️ নিরাপত্তার জন্য সেটআপ শেষে এই ফাইলটি (setup.php) ডিলিট বা রিনেম করুন!</div>
    </div>
</body>
</html>
