<?php
/**
 * Cron Job: মাসিক অটো রিমাইন্ডার
 * ==================================
 * Hostinger Cron Job এ সেট করুন:
 * php /home/u123456789/public_html/api/cron.php
 * 
 * প্রতিদিন একবার চালান, স্ক্রিপ্ট নিজে চেক করবে আজ reminder দিনে কিনা
 */
require_once __DIR__ . '/config.php';

if (file_exists(__DIR__ . '/vendor/autoload.php')) {
    require_once __DIR__ . '/vendor/autoload.php';
}

// বাংলাদেশ টাইমজোন সেট করো
date_default_timezone_set('Asia/Dhaka');

try {
    $pdo = getDB();

    // reminder_config টেবিল চেক
    $pdo->exec("CREATE TABLE IF NOT EXISTS `reminder_config` (
        `id` INT PRIMARY KEY DEFAULT 1,
        `enabled` TINYINT(1) DEFAULT 0,
        `day_of_month` INT DEFAULT 1,
        `custom_message` TEXT DEFAULT '',
        `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

    // কনফিগ পড়ো
    $stmt = $pdo->query("SELECT * FROM reminder_config WHERE id = 1");
    $config = $stmt->fetch();

    if (!$config || !$config['enabled']) {
        echo "Reminder disabled.\n";
        exit;
    }

    $today = (int)date('j'); // আজকের তারিখ (1-31)
    $reminderDay = (int)$config['day_of_month'];

    // মাসের শেষ দিন চেক (যদি reminderDay > মাসের শেষ দিন হয়)
    $lastDayOfMonth = (int)date('t');
    $effectiveDay = min($reminderDay, $lastDayOfMonth);

    if ($today !== $effectiveDay) {
        echo "Not reminder day. Today: $today, Reminder: $effectiveDay (TZ: Asia/Dhaka, Time: " . date('Y-m-d H:i:s') . ")\n";
        exit;
    }

    echo "=== মাসিক রিমাইন্ডার শুরু === (TZ: Asia/Dhaka, Time: " . date('Y-m-d H:i:s') . ")\n";

    // notifications টেবিল নিশ্চিত করো
    $pdo->exec("CREATE TABLE IF NOT EXISTS `notifications` (
        `serial` INT AUTO_INCREMENT,
        `id` VARCHAR(50) NOT NULL,
        `title` VARCHAR(500) DEFAULT '',
        `message` TEXT DEFAULT '',
        `target` VARCHAR(50) DEFAULT 'all',
        `createdBy` VARCHAR(50) DEFAULT '',
        `createdByName` VARCHAR(200) DEFAULT '',
        `createdAt` VARCHAR(30) DEFAULT '',
        `readBy` TEXT DEFAULT '',
        `dismissedBy` TEXT DEFAULT '',
        PRIMARY KEY (`id`),
        UNIQUE KEY `uk_serial` (`serial`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

    // সকল সদস্য নিয়ে আসো
    $members = $pdo->query("SELECT id, memberId, name, group_name, shares FROM members WHERE active = 1 AND role = 'member'")->fetchAll();

    if (empty($members)) {
        echo "কোনো সক্রিয় সদস্য নেই।\n";
        exit;
    }

    // গ্রুপ ডাটা
    $groups = $pdo->query("SELECT * FROM groups_table")->fetchAll();
    $groupMap = [];
    foreach ($groups as $g) {
        $groupMap[$g['name']] = $g;
    }

    // বাংলা মাসের নাম
    $banglaMonths = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
    $currentMonth = $banglaMonths[(int)date('n') - 1] . ' ' . date('Y');

    // মাসিক চাঁদা ডাটা
    $monthlyDues = $pdo->query("SELECT memberId, month, amount FROM monthly_dues")->fetchAll();
    $memberDuesMap = [];
    foreach ($monthlyDues as $d) {
        if (!isset($memberDuesMap[$d['memberId']])) $memberDuesMap[$d['memberId']] = [];
        $memberDuesMap[$d['memberId']][] = $d;
    }

    // Push সাবস্ক্রিপশন (samiti_code ফিল্টার সহ)
    // samiti_registry থেকে samiti_code বের করো
    $samitiCode = '';
    try {
        $regStmt = $pdo->query("SELECT code FROM samiti_registry LIMIT 1");
        $regRow = $regStmt->fetch();
        if ($regRow) $samitiCode = $regRow['code'];
    } catch (Exception $e) {
        // samiti_registry না থাকলে সব সাবস্ক্রিপশন নাও
    }

    $subs = [];
    if ($samitiCode) {
        $subStmt = $pdo->prepare("SELECT * FROM push_subscriptions WHERE samiti_code = ?");
        $subStmt->execute([$samitiCode]);
        $subs = $subStmt->fetchAll();
    } else {
        $subs = $pdo->query("SELECT * FROM push_subscriptions")->fetchAll();
    }
    
    $subsByMember = [];
    foreach ($subs as $s) {
        if (!isset($subsByMember[$s['member_id']])) $subsByMember[$s['member_id']] = [];
        $subsByMember[$s['member_id']][] = $s;
    }

    echo "সদস্য সংখ্যা: " . count($members) . ", পুশ সাবস্ক্রিপশন: " . count($subs) . "\n";

    // Web Push সেটআপ
    $useWebPush = class_exists('Minishlink\\WebPush\\WebPush');
    $webPush = null;
    if ($useWebPush) {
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
    } else {
        echo "⚠️ WebPush লাইব্রেরি পাওয়া যায়নি। পুশ পাঠানো যাবে না। composer install চালান।\n";
    }

    $sent = 0;
    $failed = 0;
    $customMsg = trim($config['custom_message'] ?? '');

    foreach ($members as $member) {
        $memberId = $member['memberId'] ?: $member['id'];
        $memberSubs = $subsByMember[$memberId] ?? $subsByMember[$member['id']] ?? [];

        // হিসাব করো
        $dues = $memberDuesMap[$memberId] ?? $memberDuesMap[$member['id']] ?? [];
        $totalPaid = 0;
        $currentMonthPaid = false;
        foreach ($dues as $d) {
            $totalPaid += (float)$d['amount'];
            if ($d['month'] === $currentMonth) $currentMonthPaid = true;
        }

        // গ্রুপের মাসিক হার
        $groupName = $member['group_name'] ?? '';
        $group = $groupMap[$groupName] ?? null;
        $monthlyRate = 0;
        if ($group) {
            $rates = json_decode($group['monthlyRates'] ?? '[]', true) ?: [];
            if (!empty($rates)) {
                $monthlyRate = (float)($rates[count($rates) - 1]['amount'] ?? 0);
            }
        }
        $shares = max(1, (int)($member['shares'] ?? 1));
        $perMonth = $monthlyRate * $shares;

        // মোট প্রত্যাশিত মাস গণনা
        $startDate = $group['startDate'] ?? '';
        $totalExpectedMonths = 0;
        if ($startDate) {
            $start = new \DateTime($startDate);
            $now = new \DateTime();
            $diff = $start->diff($now);
            $totalExpectedMonths = ($diff->y * 12) + $diff->m + 1;
        }
        $totalExpected = $totalExpectedMonths * $perMonth;
        $arrears = max(0, $totalExpected - $totalPaid);

        // মেসেজ তৈরি
        $title = "📊 মাসিক চাঁদা রিমাইন্ডার";
        $bodyParts = [];
        $bodyParts[] = "👤 {$member['name']}";
        $bodyParts[] = "💰 মোট জমা: ৳" . number_format($totalPaid);

        if ($arrears > 0) {
            $bodyParts[] = "⚠️ বকেয়া: ৳" . number_format($arrears);
        } else {
            $bodyParts[] = "✅ কোনো বকেয়া নেই!";
        }

        if ($currentMonthPaid) {
            $bodyParts[] = "✅ $currentMonth — পরিশোধিত";
        } else {
            $bodyParts[] = "❌ $currentMonth — এখনো জমা হয়নি";
        }

        // কাস্টম মেসেজে কিওয়ার্ড রিপ্লেস
        if ($customMsg) {
            $replacedMsg = str_replace(
                ['{name}', '{total_paid}', '{arrears}', '{month}', '{status}', '{group}', '{shares}'],
                [
                    $member['name'],
                    '৳' . number_format($totalPaid),
                    '৳' . number_format($arrears),
                    $currentMonth,
                    $currentMonthPaid ? 'পরিশোধিত ✅' : 'বকেয়া ❌',
                    $groupName,
                    $shares
                ],
                $customMsg
            );
            $bodyParts[] = "💬 $replacedMsg";
        } elseif ($arrears > 0) {
            $bodyParts[] = "🙏 অনুগ্রহ করে যত তাড়াতাড়ি সম্ভব বকেয়া পরিশোধ করুন।";
        }

        $body = implode("\n", $bodyParts);

        // পুশ সাবস্ক্রিপশন না থাকলেও স্কিপ করবে না, লুপ চলবে
        if (empty($memberSubs)) {
            echo "⚠️ {$member['name']} — পুশ সাবস্ক্রিপশন নেই, স্কিপ\n";
            continue;
        }

        $payloadJson = json_encode([
            'title' => $title,
            'body' => $body,
            'url' => '/notifications',
            'tag' => 'monthly-reminder-' . date('Y-m'),
        ]);

        // পুশ পাঠাও
        foreach ($memberSubs as $sub) {
            if ($useWebPush && $webPush) {
                $subscription = \Minishlink\WebPush\Subscription::create([
                    'endpoint' => $sub['endpoint'],
                    'publicKey' => $sub['p256dh'],
                    'authToken' => $sub['auth'],
                ]);
                $webPush->queueNotification($subscription, $payloadJson);
            }
        }
    }

    // Flush (web-push-php)
    if ($useWebPush && $webPush) {
        foreach ($webPush->flush() as $report) {
            if ($report->isSuccess()) {
                $sent++;
            } else {
                $failed++;
                // Stale cleanup
                $statusCode = $report->getResponse() ? $report->getResponse()->getStatusCode() : 0;
                if ($statusCode == 404 || $statusCode == 410) {
                    $endpoint = $report->getEndpoint();
                    $pdo->prepare("DELETE FROM push_subscriptions WHERE endpoint = ?")->execute([$endpoint]);
                    echo "🗑️ Stale subscription removed: $statusCode\n";
                }
            }
        }
    }

    // notifications টেবিলে সেভ করো — পুশ যাক বা না যাক, ইন-অ্যাপ নোটিফিকেশন সবসময় তৈরি হবে
    $notifId = bin2hex(random_bytes(8));
    $summaryTitle = "📊 মাসিক চাঁদা রিমাইন্ডার — $currentMonth";
    $summaryBody = "প্রিয় সদস্য, আপনার মাসিক চাঁদার হিসাব চেক করুন। আপনার প্রোফাইলে বিস্তারিত দেখুন।";
    if ($customMsg) {
        $summaryBody = str_replace(
            ['{name}', '{total_paid}', '{arrears}', '{month}', '{status}', '{group}', '{shares}'],
            ['সদস্য', '', '', $currentMonth, '', '', ''],
            $customMsg
        );
    }
    try {
        $pdo->prepare("INSERT INTO notifications (id, title, message, target, createdBy, createdByName, createdAt, readBy, dismissedBy) VALUES (?,?,?,?,?,?,?,?,?)")
            ->execute([$notifId, $summaryTitle, $summaryBody, 'all', 'system', 'অটো রিমাইন্ডার', date('Y-m-d H:i:s'), '', '']);
        echo "✅ Notification saved to DB.\n";
    } catch (Exception $e) {
        echo "❌ Notification save failed: " . $e->getMessage() . "\n";
    }

    echo "=== রিমাইন্ডার সম্পন্ন: পুশ পাঠানো $sent, ব্যর্থ $failed, ইন-অ্যাপ নোটিফিকেশন তৈরি হয়েছে ===\n";

} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . "\n";
    exit(1);
}