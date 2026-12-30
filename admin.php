<?php
require __DIR__ . '/db.php';
session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax']);
session_start();
$_SESSION['csrf'] ??= bin2hex(random_bytes(16));

function back($msg, $ok = true) { $_SESSION['flash'] = [$msg, $ok]; header('Location: admin.php'); exit; }
function upload() {
    $f = $_FILES['file'] ?? null;
    if (!$f || $f['error'] === UPLOAD_ERR_NO_FILE) return null;
    $types = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_GIF => 'gif', IMAGETYPE_WEBP => 'webp'];
    $info = ($f['error'] === UPLOAD_ERR_OK && $f['size'] <= 2097152) ? getimagesize($f['tmp_name']) : false;
    if (!$info || !isset($types[$info[2]])) back('Use a JPG, PNG, GIF or WebP image under 2 MB.', false);
    if (!is_dir(__DIR__ . '/uploads')) mkdir(__DIR__ . '/uploads', 0755);
    $path = 'uploads/' . bin2hex(random_bytes(8)) . '.' . $types[$info[2]];
    if (!move_uploaded_file($f['tmp_name'], __DIR__ . '/' . $path)) back('The image could not be saved.', false);
    return $path;
}
function drop_file($p) { if (preg_match('~^uploads/[0-9a-f]{16}\.(jpg|png|gif|webp)$~', $p)) @unlink(__DIR__ . '/' . $p); }
function web($u) { return preg_match('~^https?://~i', $u); }

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!hash_equals($_SESSION['csrf'], (string)($_POST['csrf'] ?? ''))) back('Session expired or file too large. Try again.', false);
    $do = $_POST['do'] ?? '';
    if ($do === 'login') {
        if (ADMIN_PASSWORD !== '' && hash_equals(ADMIN_PASSWORD, (string)($_POST['password'] ?? ''))) {
            session_regenerate_id(true); $_SESSION['admin'] = true; back('You are logged in.');
        }
        sleep(1); back('Wrong password.', false);
    }
    if (empty($_SESSION['admin'])) back('Please log in first.', false);
    $id = (int)($_POST['id'] ?? 0);
    $name = trim((string)($_POST['name'] ?? ''));
    if ($do === 'logout') { $_SESSION = []; session_regenerate_id(true); back('You are logged out.'); }
    if ($do === 'save_cat') {
        if ($name === '') back('Category name is required.', false);
        if ($id) { run('UPDATE categories SET name=? WHERE id=?', [$name, $id]); back("Category “{$name}” updated."); }
        run('INSERT INTO categories(name) VALUES(?)', [$name]); back("Category “{$name}” added.");
    }
    if ($do === 'del_cat') {
        foreach (run('SELECT img FROM games WHERE cat=?', [$id])->fetchAll() as $g) drop_file($g['img']);
        run('DELETE FROM categories WHERE id=?', [$id]); back('Category and its games deleted.');
    }
    if ($do === 'save_game') {
        $cat = (int)($_POST['cat'] ?? 0);
        $link = trim((string)($_POST['link'] ?? ''));
        $url = trim((string)($_POST['img_url'] ?? ''));
        $old = (string)run('SELECT img FROM games WHERE id=?', [$id])->fetchColumn();
        if ($name === '' || !run('SELECT id FROM categories WHERE id=?', [$cat])->fetch()) back('Add a name and choose a category.', false);
        if (!web($link) || ($url !== '' && !web($url))) back('Links must start with http:// or https://', false);
        $img = upload() ?? ($url ?: $old);
        if ($img === '') back('Please add an image.', false);
        if ($old !== $img) drop_file($old);
        if ($id) { run('UPDATE games SET name=?, cat=?, img=?, link=? WHERE id=?', [$name, $cat, $img, $link, $id]); back("“{$name}” updated."); }
        run('INSERT INTO games(name,cat,img,link) VALUES(?,?,?,?)', [$name, $cat, $img, $link]); back("“{$name}” added.");
    }
    if ($do === 'del_game') {
        drop_file((string)run('SELECT img FROM games WHERE id=?', [$id])->fetchColumn());
        run('DELETE FROM games WHERE id=?', [$id]); back('Game deleted.');
    }
    back('Unknown action.', false);
}
$flash = $_SESSION['flash'] ?? null; unset($_SESSION['flash']);
$token = '<input type="hidden" name="csrf" value="' . $_SESSION['csrf'] . '">';
$cats = run('SELECT * FROM categories ORDER BY id')->fetchAll();
$games = run('SELECT g.*, c.name AS cat_name FROM games g JOIN categories c ON c.id=g.cat ORDER BY g.id DESC')->fetchAll();
$ec = run('SELECT * FROM categories WHERE id=?', [(int)($_GET['cat'] ?? 0)])->fetch() ?: [];
$eg = run('SELECT * FROM games WHERE id=?', [(int)($_GET['game'] ?? 0)])->fetch() ?: [];
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Admin Panel | SOHAN GAME</title>
<link rel="icon" href="favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="manifest" href="manifest.json">
<meta name="application-name" content="SOHAN GAME">
<meta name="apple-mobile-web-app-title" content="SOHAN GAME">
<meta name="theme-color" content="#1f2430">
<link href="https://fonts.googleapis.com/css2?family=Baloo+Da+2:wght@500;700;800&display=swap" rel="stylesheet">
<style>
:root{--ink:#1f2430;--red:#e8432e}
*{box-sizing:border-box;margin:0}
html{color-scheme:light;scroll-behavior:smooth}
body{background:#fff;color:var(--ink);font-family:"Baloo Da 2",system-ui,sans-serif;font-weight:500}
button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #ffc933;outline-offset:2px}
@media(prefers-reduced-motion:reduce){*,*::before{animation:none!important;transition:none!important}}

body{max-width:660px;margin:0 auto;padding:24px 16px 80px}
h1{font-weight:800}h2{margin-bottom:12px}p{margin:8px 0}a{color:var(--red)}
section{border:1px solid #e9eaee;border-radius:20px;padding:20px;margin:22px 0;box-shadow:0 6px 0 #e3e5ea;animation:rise .5s backwards}
section:nth-of-type(2){animation-delay:.1s}section:nth-of-type(3){animation-delay:.2s}
@keyframes rise{from{opacity:0;transform:perspective(800px) rotateX(-18deg) translateY(30px)}}
input,select,button{font:inherit;padding:7px 14px;border:2px solid #d8dbe2;border-radius:12px;background:#fff;color:var(--ink);max-width:100%}
form input,form select{width:100%;margin-bottom:10px}
input[type=file]{border:0;padding-inline:0}
label{display:block}
button{cursor:pointer;font-weight:700;background:var(--ink);color:#fff;border-color:var(--ink);border-radius:30px;box-shadow:0 3px 0 #0003}
button:active{translate:0 3px;box-shadow:none}
#cancel,button[data-act]{background:#fff;color:var(--ink)}
button[data-act]{font-size:.85rem;padding:2px 12px}
button.del{color:var(--red);border-color:var(--red)}
.row{display:flex;gap:10px;align-items:center;padding:10px 0;border-top:1px dashed #d8dbe2;transition:padding .2s}
.row:hover{padding-left:6px}
.row span{flex:1;overflow-wrap:anywhere;line-height:1.2}
.row img{width:50px;height:50px;object-fit:cover;border-radius:12px}
small{color:#777}
#cats,#games{margin-top:14px}
#preview{width:96px;height:96px;object-fit:cover;border-radius:16px;margin-bottom:10px;border:2px solid var(--ink)}
#preview[hidden]{display:none}
#toast{position:fixed;left:50%;bottom:20px;translate:-50% 90px;background:var(--ink);color:#fff;padding:6px 22px;border-radius:30px;transition:.3s}
#toast.on{translate:-50% 0}

body::before{content:"";position:fixed;left:0;right:0;top:0;height:9px;background:linear-gradient(90deg,#e8432e 25%,#f5b301 0 50%,#1fa971 0 75%,#2f6fed 0)}
h1{font-size:2.2rem;border-bottom:3px dashed #d8dbe2}
section{animation:none;border:2px solid var(--ink);box-shadow:7px 7px 0 var(--c,var(--red))}
section:nth-of-type(2){--c:#2f6fed}section:nth-of-type(3){--c:#1fa971}
section h2::before{content:"";display:inline-block;width:11px;height:20px;margin-right:10px;border-radius:6px;background:var(--c,var(--red))}
input,select{border-color:#c9ced8}
.row img{border:2px solid var(--ink)}

body{max-width:1080px}h1{border:0}
.top{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;border-bottom:3px dashed #d8dbe2;padding-bottom:12px}
.top form{display:inline}
.stats{display:flex;gap:16px;margin-top:20px}
.stats div{flex:1;border:2px solid var(--ink);border-radius:18px;padding:10px 18px;box-shadow:0 6px 0 #f5b301}
.stats b{display:block;font-size:2.2rem;line-height:1.1}
.cols{display:grid;gap:0 28px}
@media(min-width:820px){.cols{grid-template-columns:1fr 1.5fr;align-items:start}}
.btn{display:inline-block;text-decoration:none;color:var(--ink);font-size:.85rem;font-weight:700;border:2px solid var(--ink);border-radius:30px;padding:2px 12px}
.row button{font-size:.85rem;padding:2px 12px}
button.del{background:#fff}
.login{max-width:360px;margin:12vh auto}
.toast{position:fixed;z-index:9;top:22px;left:50%;translate:-50% 0;display:flex;gap:14px;align-items:center;width:min(92vw,370px);padding:14px 18px 18px;cursor:pointer;background:#fff;border:2px solid var(--ink);border-radius:20px;box-shadow:0 8px 0 var(--t,#1fa971),0 22px 40px #0003;animation:drop .5s cubic-bezier(.2,1.5,.4,1),leave .4s 3.5s forwards}
.toast i{flex:none;position:relative;width:44px;height:44px;border-radius:50%;background:var(--t,#1fa971);animation:pop .5s .2s backwards}
.toast i::after{content:"";position:absolute;left:16px;top:9px;width:11px;height:21px;border:solid #fff;border-width:0 4px 4px 0;rotate:45deg}
.toast::after{content:"";position:absolute;left:18px;right:18px;bottom:6px;height:4px;border-radius:4px;background:var(--t,#1fa971);transform-origin:left;animation:shrink 3.5s linear forwards}
.toast.bad{--t:var(--red)}
.toast.bad i::after{content:"!";inset:0;width:auto;height:auto;border:0;rotate:0deg;text-align:center;color:#fff;font:800 26px/44px sans-serif}
@keyframes drop{from{opacity:0;translate:-50% -50px}}
@keyframes leave{to{opacity:0;translate:-50% -30px;visibility:hidden}}
@keyframes pop{from{scale:0}}
@keyframes shrink{to{transform:scaleX(0)}}
dialog{margin:auto;width:min(92vw,360px);padding:26px;text-align:center;border:2px solid var(--ink);border-radius:24px;box-shadow:8px 8px 0 var(--red)}
dialog::backdrop{background:#1f243099}
#no{background:#fff;color:var(--ink)}
#yes{background:var(--red);color:#fff;border-color:var(--red)}
.logo{display:block;width:130px;border-radius:26px;margin:0 auto 14px}
.mini{width:48px;height:48px;border-radius:11px;vertical-align:middle;margin-right:10px}
</style>
</head>
<body>
<?php if ($flash): ?>
<div class="toast <?= $flash[1] ? '' : 'bad' ?>" role="status" onclick="this.remove()"><i></i><div><b><?= $flash[1] ? 'Success!' : 'Something went wrong' ?></b><br><?= e($flash[0]) ?></div></div>
<?php endif ?>
<?php if (empty($_SESSION['admin'])): ?>
<section class="login"><img class="logo" src="logo.png" alt="SOHAN GAME"><h2>Admin login</h2>
<?php if (ADMIN_PASSWORD === ''): ?><p>First set ADMIN_PASSWORD in Render &gt; Environment.</p>
<?php else: ?><form method="post"><?= $token ?><input type="password" name="password" placeholder="Password" required autofocus><button name="do" value="login">Log in</button></form><?php endif ?>
</section>
<?php else: ?>
<div class="top"><h1><img class="mini" src="logo.png" alt="">SOHAN GAME Admin</h1><div><a class="btn" href="index.php" target="_blank">View site</a> <form method="post"><?= $token ?><button name="do" value="logout">Log out</button></form></div></div>
<div class="stats"><div><b><?= count($cats) ?></b>Categories</div><div><b><?= count($games) ?></b>Games</div></div>
<div class="cols">
<section><h2><?= $ec ? 'Edit category' : 'Add category' ?></h2>
<form method="post" id="catForm"><?= $token ?><input type="hidden" name="id" value="<?= e($ec['id'] ?? '') ?>">
<input name="name" placeholder="Category name" value="<?= e($ec['name'] ?? '') ?>" required>
<button name="do" value="save_cat">Save category</button><?php if ($ec): ?> <a class="btn" href="admin.php">Cancel</a><?php endif ?></form>
<div id="cats">
<?php foreach ($cats as $c): ?>
<div class="row"><span><?= e($c['name']) ?></span><a class="btn" href="?cat=<?= $c['id'] ?>#catForm">Edit</a>
<form method="post" data-ask="Delete “<?= e($c['name']) ?>” and all its games?"><?= $token ?><input type="hidden" name="id" value="<?= $c['id'] ?>"><input type="hidden" name="do" value="del_cat"><button class="del">Delete</button></form></div>
<?php endforeach ?>
</div></section>
<section><h2><?= $eg ? 'Edit game' : 'Add game' ?></h2>
<form method="post" enctype="multipart/form-data" id="gameForm"><?= $token ?><input type="hidden" name="id" value="<?= e($eg['id'] ?? '') ?>">
<input name="name" placeholder="Game name" value="<?= e($eg['name'] ?? '') ?>" required>
<select name="cat" required><option value="">Choose a category</option>
<?php foreach ($cats as $c): ?><option value="<?= $c['id'] ?>" <?= ($eg['cat'] ?? 0) == $c['id'] ? 'selected' : '' ?>><?= e($c['name']) ?></option><?php endforeach ?>
</select>
<label>Upload an image (up to 2 MB) <input id="file" type="file" name="file" accept="image/*"></label>
<img id="preview" src="<?= e($eg['img'] ?? '') ?>" alt="" <?= $eg ? '' : 'hidden' ?>>
<input id="imgUrl" type="url" name="img_url" placeholder="Or paste an image link" value="<?= e(web($eg['img'] ?? '') ? $eg['img'] : '') ?>">
<input type="url" name="link" placeholder="Game link (https://...)" value="<?= e($eg['link'] ?? '') ?>" required>
<button name="do" value="save_game">Save game</button><?php if ($eg): ?> <a class="btn" href="admin.php">Cancel</a><?php endif ?></form>
<div id="games">
<?php foreach ($games as $g): ?>
<div class="row"><img src="<?= e($g['img']) ?>" alt=""><span><?= e($g['name']) ?><br><small><?= e($g['cat_name']) ?></small></span><a class="btn" href="?game=<?= $g['id'] ?>#gameForm">Edit</a>
<form method="post" data-ask="Delete “<?= e($g['name']) ?>”?"><?= $token ?><input type="hidden" name="id" value="<?= $g['id'] ?>"><input type="hidden" name="do" value="del_game"><button class="del">Delete</button></form></div>
<?php endforeach ?>
</div></section>
</div>
<dialog id="ask"><h2>Are you sure?</h2><p id="askText"></p><button id="no" type="button">Keep it</button> <button id="yes" type="button">Delete</button></dialog>
<script>
const $=id=>document.getElementById(id);
let pending;
document.querySelectorAll('form[data-ask]').forEach(f=>f.onsubmit=e=>{e.preventDefault(); pending=f; $('askText').textContent=f.dataset.ask; $('ask').showModal();});
$('no').onclick=()=>$('ask').close();
$('yes').onclick=()=>pending.submit();
const show=src=>{$('preview').src=src; $('preview').hidden=!src;};
$('file').onchange=e=>{const f=e.target.files[0]; if(f)show(URL.createObjectURL(f));};
$('imgUrl').oninput=e=>show(e.target.value.trim());
</script>
<?php endif ?>
</body>
</html>
