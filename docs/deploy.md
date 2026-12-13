# 部署说明 — TypeQuest

> 本项目是**纯静态站点**：没有构建、没有依赖、没有后端、没有网络请求。
> 所谓"部署"，就是把下面这几个文件放到任意一个静态文件服务器上，然后用浏览器打开 `index.html`。
> 本文给出四种真实场景的做法、缓存策略、发布检查清单与回滚方式。
>
> 变更记录见 [`../FIXLOG.md`](../FIXLOG.md)（FIX-022 建立了本文）。

---

## 1. 发布哪些文件

| 需要发布 | 说明 | 体积（约） |
|----------|------|-----------|
| `index.html` | 唯一入口 | 23 KB |
| `css/` | 8 个样式表 | 76 KB |
| `js/` | 10 个脚本 + `js/modes/` 5 个模式脚本 | 164 KB |
| `docs/parent-guide.html` | 家长图文说明，页面右上角「📘 家长图文说明」链接指向它 | 16 KB |

**合计约 280 KB**，无图片文件（图形全部内联 SVG，音效 Web Audio 合成），整个目录拷走即可运行。

| 不必发布 | 原因 |
|----------|------|
| `tests/`、`.github/` | 开发期测试与 CI，访问者用不到 |
| `docs/requirements.md`、`docs/iterations/` | 需求文档与迭代记录（含 1 MB 截图） |
| `FIXLOG.md`、`README*.md`、`LICENSE` | 仓库文档；放在站点上无害，只是多余 |

> ⚠️ **路径必须保持相对**。`index.html` 里全是 `css/base.css`、`js/app.js` 这样的相对引用，因此站点既可以放在域名根（`https://example.com/`），也可以放在子目录（`https://example.com/typing/` 或 GitHub Pages 的 `/<仓库名>/`）。**不要改成 `/css/...` 这种绝对路径**，否则子目录部署会全线 404。

---

## 2. 部署场景（按你的托管方式选一个）

### A. 双击即玩（`file://`，零部署）

直接把项目目录（或压缩包）拷给孩子，双击 `index.html`。

- ✅ 不需要任何服务器，断网可用，最省事
- ⚠️ `file://` 下各浏览器对 `localStorage` 策略不同（Chrome 可用并按来源隔离，部分浏览器/隐私模式会拒绝写入）。项目对此**有内存降级**：拒绝写入时仍能玩，只是关掉页面后进度不留
- ⚠️ 同一个 `index.html` 在 `file://` 下的存档与 HTTP 部署的存档**互不相通**（不同 origin）

适合：一台电脑一个人用、U 盘分发。

### B. 局域网共享（老师/家长多台设备）

挑一台常开的机器当服务器，在项目根目录执行：

```bash
# Python 3 自带，无需安装任何东西（与项目零依赖的理念一致）
python3 -m http.server 8000 --bind 0.0.0.0
```

然后其它设备访问 `http://<这台机器的IP>:8000/`（macOS 查 IP：`ipconfig getifaddr en0`）。

- 走的是 HTTP，每台设备各自一份 `localStorage` 存档（同一台设备同一浏览器才共享进度）
- 这是**临时**服务：关掉终端就停；只在可信内网使用

### C. 公网静态托管 —— GitHub Pages（推荐）

仓库已经是标准 git 仓库（`wingwangsz/TypeQuest`），最省事的做法是用分支部署：

1. 仓库 **Settings → Pages**
2. **Source** 选 `Deploy from a branch`
3. **Branch** 选 `main`，目录选 `/ (root)`，保存
4. 等 1 分钟左右，站点地址为 `https://<用户名>.github.io/TypeQuest/`

发布流程就是普通的推送：

```bash
git add -A
git commit -m "release: 批次 1-4 修复（键盘实例化/暂停/共用层/换目标保进度）"
git push origin main
```

几点实情：

- **Pages 直接从 `main` 发布的，是"当前提交的仓库根目录"** ——`tests/`、`docs/iterations/` 也会被一起公开（本仓库是 MIT 开源，无妨；若不想公开，改用下面的 Actions 方式按需挑文件）
- **CDN 缓存约 10 分钟**：推送后立刻刷新可能还是旧文件，这是 GitHub 侧的缓存，不是本地问题
- **Jekyll 会先跑一遍**：纯静态项目用不到它。想跳过（更快、避免任何文件名被吞），在仓库根加一个空文件 `.nojekyll`
- 目前**没有** Pages 部署的 Action，`test.yml` 只负责跑测试

> **想用测试当发布闸门**（测试不过就不发布），把上面的分支部署换成 Actions：
> 用 `actions/upload-pages-artifact` + `actions/deploy-pages`，在同一个 workflow 里先跑
> `node tests/run.js` / `node tests/dom-smoke.js`，通过后再上传 `index.html`、`css/`、`js/`、`docs/parent-guide.html`。
> 代价是要在 Settings → Pages 里把 Source 切到 `GitHub Actions`。

### D. 内网 Nginx（学校机房 / 公司内网）

```nginx
server {
    listen 80;
    server_name typing.local;          # 换成实际域名或留 _

    root /srv/typequest;               # 只放 index.html、css/、js/、docs/parent-guide.html
    index index.html;

    # 单页应用无需 rewrite；直接按路径找文件，找不到就 404（本项目没有路由）
    location / {
        try_files $uri $uri/ =404;
    }

    gzip on;
    gzip_types text/css application/javascript image/svg+xml;
    gzip_min_length 1024;

    # HTML 不缓存：保证一推送就能看到新版本
    location = /index.html {
        add_header Cache-Control "no-cache, must-revalidate";
    }

    # 带 ?v=N 的静态资源可以放心长缓存（改版本号即换 URL）
    location ~* \.(css|js)$ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
}
```

```bash
rsync -av --delete \
  --include='index.html' --include='css/***' --include='js/***' \
  --include='docs/parent-guide.html' --exclude='*' \
  ./ user@TARGET_HOST:/srv/typequest/
```

### E. 对象存储 / CDN（阿里云 OSS、腾讯云 COS、S3 + CloudFront）

- 上传第 1 节里那四类文件，**保持目录层级**不变（`css/`、`js/`、`js/modes/`、`docs/`）
- 默认首页设为 `index.html`，`Content-Type` 要正确：`.css → text/css`、`.js → application/javascript`、`.html → text/html`
- 缓存：`index.html` 设 `no-cache`，其余按 URL 长缓存 —— 版本号 `?v=N` 会让查询串变化，天然击穿缓存
- 国内 CDN 域名需要备案；只想给自家孩子用的话，场景 A/B 更省事

### F. NAS 上的 Docker Nginx（自有硬件，最常见）

**先回答「要不要打包」：不用。** 这个项目没有构建步骤，源码就是产物——`index.html` 里的引用直接指向 `css/`、`js/`，浏览器拿到什么就执行什么。所以"打包"只能是**传输手段**（tar/zip），解压出来还是同样的散文件；真正需要打包的只有一种情形：把它烘进 Docker 镜像以固化版本（见下面路线 3），那是为了回滚，不是因为要编译。

| 路线 | 做法 | 改文件后要重启容器吗 | 回滚粒度 | 适用 |
|------|------|----------------------|----------|------|
| **1（推荐）** bind mount | 宿主机目录挂进容器，直接改文件 | 否 | 目录 / 备份包 | 家用 NAS、经常小改 |
| 2 `docker cp` | 拷进容器内部 | 否，但**容器一重建就丢** | 无 | 应急，别长期用 |
| 3 烘进镜像 | `Dockerfile` COPY + 打 tag | 是（切镜像） | 镜像 tag | 想「一次构建、按版本回滚」 |

#### 路线 1：绑定挂载（推荐）

**① 找到容器和它挂载的目录**

```bash
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Ports}}'
docker inspect --format '{{range .Mounts}}{{.Type}} {{.Source}} → {{.Destination}}{{"\n"}}{{end}}' <nginx容器名>
```

看到类似 `/volume1/docker/nginx/html → /usr/share/nginx/html` 这一行，左边就是你要放文件的地方。
若一条挂载都没有（全是匿名卷），先给容器加一个 `-v 宿主机目录:/usr/share/nginx/html` 的挂载再继续。

**② 决定放根目录还是子目录**

- 根：`/usr/share/nginx/html/` → 访问 `http://NAS:端口/`（会顶掉 nginx 默认欢迎页）
- 子目录：`/usr/share/nginx/html/typequest/` → 访问 `http://NAS:端口/typequest/`（**推荐**，同机还能放别的站点）

本项目全站用相对路径，**放子目录不需要改任何一个文件**（已实测，见 `FIXLOG.md` V-25）。

**③ 只同步那四类文件**

```bash
# 先空跑，确认清单和目标路径
rsync -av --dry-run \
  index.html css js docs/parent-guide.html \
  admin@NAS_HOST:/volume1/docker/nginx/html/typequest/

# 没问题再去掉 --dry-run 跑一遍；想把目标里的陈旧文件一起清掉，加 --delete
```

（威联通常见 `/share/Container/...`，以 `docker inspect` 看到的 `Source` 为准。）

没有 rsync 就用 tar——这里的"打包"只为省一次网络往返：

```bash
tar czf typequest-$(date +%Y%m%d-%H%M).tgz index.html css js docs/parent-guide.html
scp typequest-*.tgz admin@NAS_HOST:/tmp/
ssh admin@NAS_HOST 'tar xzf /tmp/typequest-*.tgz -C /volume1/docker/nginx/html/typequest/'
```

**④ 权限（NAS 上最容易踩的坑）**

容器里的 nginx worker 通常以 `nginx`（uid 101）运行，**只要能读**就够：

```bash
chmod -R a+rX /volume1/docker/nginx/html/typequest
# 在容器里验证一次：能列出来，说明路径和权限都对
docker exec <nginx容器名> ls -l /usr/share/nginx/html/typequest/index.html
```

`chmod -R 777` 没必要，也会让 NAS 的权限记录变脏。

**⑤ nginx 配置（子目录版，替换 `conf.d/default.conf` 里的 server 块）**

```nginx
server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;      # 子目录站点靠 root + 完整 URI 命中，不需要 alias
    index index.html;

    location /typequest/ {
        try_files $uri $uri/ =404;
    }

    # HTML 不缓存：一同步就能看到新版本
    location = /typequest/index.html {
        add_header Cache-Control "no-cache, must-revalidate";
    }

    # 带 ?v=N 的静态资源放心长缓存（改版本号即换 URL）
    location ~* ^/typequest/.*\.(css|js)$ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    gzip on;
    gzip_types text/css application/javascript image/svg+xml;
}
```

要点：

- 用 `root` + 完整 URI，**不要 `alias` + `try_files`**——老版本 nginx 在这里有已知的路径拼接问题，会 404 得莫名其妙
- 子 `location` 里写 `add_header` 会**覆盖**父级的继承，所以缓存头要在每个 location 里写全
- 改完先验配置再平滑重载：`docker exec <容器> nginx -t && docker exec <容器> nginx -s reload`
- 端口看 `docker ps` 的 `PORTS` 列：NAS 上 80 常被系统界面占用，实际多为 `8080:80`，访问时带上端口

#### 变体：子域名 + HTTPS（站点就在根路径，没有 `/typequest` 这一层）

用子域名时整站就是站点根，**与上面的子目录版只有两处差别**：

1. `root` 指向站点自己的目录（不再多一层前缀目录名）
2. 正则 `location` 去掉 `^/typequest/` 前缀

```nginx
server {
    listen 8443 ssl;
    # http2 on;                          # nginx ≥ 1.25.1；老版本改成 listen 8443 ssl http2;
    server_name typequest.luobonas.cn;

    ssl_certificate      /etc/nginx/conf.d/cert/luobonas.cn.pem;
    ssl_certificate_key  /etc/nginx/conf.d/cert/luobonas.cn.key;
    ssl_session_timeout  5m;
    ssl_protocols        TLSv1.2 TLSv1.3;
    ssl_ciphers          ECDHE-RSA-AES128-GCM-SHA256:HIGH:!aNULL:!MD5:!RC4:!DHE;
    ssl_prefer_server_ciphers on;

    # 站点文件直接放这个目录下：index.html / css/ / js/ / docs/
    root  /usr/share/nginx/html/type_quest;
    index index.html;

    charset utf-8;
    server_tokens off;

    # 访问 / 时 index 指令内部重定向到 /index.html，因此会命中下面的精确匹配
    location / { try_files $uri $uri/ =404; }

    location = /index.html {                       # HTML 不缓存
        add_header Cache-Control "no-cache, must-revalidate";
    }
    location ~* \.(css|js)$ {                      # 带 ?v=N 的资源长缓存
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_comp_level 5;
    gzip_types text/css application/javascript text/javascript application/json image/svg+xml;
    # text/html 默认就会 gzip，不要写进 gzip_types
}
```

选配（NAS 的 80 端口没被系统界面占用时）：

```nginx
server {
    listen 80;
    server_name typequest.luobonas.cn;
    return 301 https://$host:8443$request_uri;
}
```

针对「根路径 + 子域名」的要点：

- **正则 `location ~* \.(css|js)$` 不能带路径前缀**：一旦写成 `^/typequest/.*\.(css|js)$`，在根路径部署下永远匹配不上——不报错、只是长缓存静默失效，每次回源
- 全站 **0 处绝对路径、0 个 CSS `url()`、0 个 `fetch()`**（V-26 实测），所以根路径和子目录**都不需要改任何一个文件**
- 目录名与 `root` 必须逐字一致（这里是 `type_quest`，注意是下划线），否则 403/404
- `add_header` 不继承：将来若在 `server` 层加 HSTS 等，要在每个 `location` 里重复，或抽成 `include` 片段
- `docs/parent-guide.html` 里的「在线试玩」已改成相对路径 `../index.html`，换域名/换部署方式都不用再动文件

验证（DNS 还没指向 NAS 时用 `--resolve` 直连）：

```bash
docker exec <容器> nginx -t && docker exec <容器> nginx -s reload

curl -sk --resolve typequest.luobonas.cn:8443:NAS_IP \
  -o /dev/null -w '%{http_code}\n' https://typequest.luobonas.cn:8443/

curl -sk https://typequest.luobonas.cn:8443/ | grep -o '?v=[0-9]*' | sort -u            # 只应一个数字
curl -skI https://typequest.luobonas.cn:8443/ | grep -i cache-control                   # no-cache
curl -skI "https://typequest.luobonas.cn:8443/js/app.js?v=9" | grep -i cache-control    # immutable
```

**⑥ 校验**

```bash
curl -I http://NAS_HOST:PORT/typequest/
curl -s http://NAS_HOST:PORT/typequest/ | grep -o '?v=[0-9]*' | sort -u   # 只应输出一个数字
curl -o /dev/null -w '%{http_code} %{content_type}\n' \
  "http://NAS_HOST:PORT/typequest/js/modes/typing-scene.js?v=9"           # 期望 200 且不是 text/plain
```

浏览器再确认：四个模式各进一次、家长说明页能打开、刷新后星级还在、控制台无红字。

**⑦ 更新与回滚**

- 更新：本地改代码 → bump `?v=N` → 跑两层测试 → 重新 rsync → `curl` 确认版本号已变 → 浏览器刷新
- 回滚：`git revert` 后重新 rsync；或把上一份 `.tgz` 解回去；走路线 3 则切回旧镜像 tag

#### 路线 3：想「打包」成镜像时

```dockerfile
FROM nginx:alpine
COPY index.html /usr/share/nginx/html/
COPY css  /usr/share/nginx/html/css
COPY js   /usr/share/nginx/html/js
COPY docs/parent-guide.html /usr/share/nginx/html/docs/
```

```bash
docker build -t typequest:1.0.0 .
```

好处：镜像 tag 就是版本，回滚 = `docker run typequest:0.9.0`；坏处：改一个错别字也要重建（这点体积不值得），而且 `?v=N` 的缓存规则照样要遵守。

> ⚠️ 三个常见误会：本项目**没有** `npm install` / `npm run build` 这类步骤；**不要**做 minify/bundle（会打断 `?v=N` 的相对路径，也会让「双击 index.html」失效）；**不要**只拷 `index.html`——`css/`、`js/`（含 `js/modes/`）、`docs/parent-guide.html` 一个都不能少。

> 验证边界（老实说）：上面的**子目录部署**已在本地用 HTTP 服务器实测（四类资源 200、MIME 正确、CSS 生效、能进模式，见 `FIXLOG.md` V-25）；`nginx` 配置片段是通过「相对路径实测 + nginx `root`/`location` 语义」推导的，**没有在真实 NAS/Docker 上跑过**。实际差异通常只在目录命名与宿主机端口，若出现 404，先核对 `root` 与子目录名是否严格一致。

---

## 3. 缓存策略（这个项目唯一的坑）

项目是零构建的，`index.html` 里每个资源的 `?v=N` 是**唯一**的缓存刷新手段（见 `FIXLOG.md` FIX-019）：

```html
<link rel="stylesheet" href="css/base.css?v=9">
<script src="js/modes/typing-scene.js?v=9"></script>
```

因此：

1. **改了任何 `css/` 或 `js/` 文件，必须把 `index.html` 里全部资源的 `?v=N` 统一 +1**
   （一次性全量替换，保持同一个数字，别新旧混用）
2. `index.html` 本身要允许重新验证（`no-cache` 或短 `max-age`），否则孩子看到的是旧页面 + 旧版本号，问题照旧
3. 判断线上是不是最新版本：打开页面 → 查看源码 → 对比 `?v=` 的值

```bash
# 一行完成版本号 +1（把 9 换成当前值）
perl -pi -e 's/\?v=9/?v=10/g' index.html
```

---

## 4. 发布检查清单

上线前在本地跑一遍，四条都要过：

- [ ] `node tests/run.js` → **PASS 122 / FAIL 0**
- [ ] `node tests/dom-smoke.js` → **PASS 58 / FAIL 0**（需要本机有 Chrome/Edge；无浏览器会打印"跳过"并以 0 退出）
- [ ] 已 bump 版本号并使 `index.html` 里所有 `?v=` 一致
- [ ] 打开部署后的 URL：控制台**零红色报错**、四个模式各进一次、家长说明页能打开、刷新后星级还在

`tests/manual-checklist.md` 是完整验收清单（Safari / Firefox 手工项在那里）。

---

## 5. 一次完整的发布（以 GitHub Pages 为例）

```bash
cd /path/to/TypeQuest

node tests/run.js            # 1. 两层测试
node tests/dom-smoke.js

perl -pi -e 's/\?v=9/?v=10/g' index.html    # 2. bump 版本号（若本次改了 css/js）
node tests/dom-smoke.js      #    改完再跑一次（版本号也影响资源加载）

git status                   # 3. 看清要提交什么
git add -A
git commit -m "release: ..."
git push origin main         # 4. 推送即发布（Pages 分支模式）

sleep 600                    # 5. 等 Pages 的 CDN 缓存过期（约 10 分钟）
curl -s https://wingwangsz.github.io/TypeQuest/ | grep -o '?v=[0-9]*' | sort -u   # 确认线上版本号
```

最后那条 `curl` 只应输出**一个**版本号；出现两个不同数字说明 `index.html` 里的 `?v=` 没统一。

---

## 6. 回滚

| 想回到什么状态 | 做法 |
|----------------|------|
| 上一个已发布版本 | `git revert <提交>` 后 `git push`（Pages 随之重新发布）；或 `git reset --hard <旧提交>` + 强推（会改写历史，谨慎） |
| 只回滚某一处修复 | 按 `FIXLOG.md` 对应条目的「回滚」段执行，它写清了改回哪个文件的哪段 |
| 本地救急（不想动远程） | 直接改文件 + bump 版本号再推送；`?v=N` 会让客户端立刻拿到新文件 |
| NAS（Docker Nginx） | 把上一份 `typequest-*.tgz` 解回去，或 `git revert` 后重新 rsync；不需要重启容器（bind mount 热生效） |
| Pages 站点整个下线 | Settings → Pages → 移除 Source（或把仓库转为私有） |

---

## 7. 已知边界（部署后仍成立）

- **无后端 = 无跨设备同步**：进度存在各自浏览器的 `localStorage`（键名 `typequest_save_v1`），换设备/换浏览器就是新存档；清浏览器数据会丢
- **无账号体系**：需求 §10 明确不做多用户，兄弟姐妹共用一个存档，用家长面板的「🧹 进度管理」重置
- **无 Service Worker**：不需要"离线可用"，因为 `file://` 本来就能玩；HTTP 部署后断网会打不开
- **无埋点、无第三方请求**：部署后 Network 面板里只有本站资源，出现外部域名说明文件被改过
- **HTTPS 不是必需**：本项目不用剪贴板、摄像头、定位等需要安全上下文的 API；但公网托管建议开 HTTPS（浏览器对 `http://` 页面的音频自动播放策略更严）
