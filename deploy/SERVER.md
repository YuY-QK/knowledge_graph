# 服务器接入说明

写给自己动手接服务器的你。路线 B 的命令在 Ubuntu 24.04 上逐段试过，哪些没试见最后一节。

## 1. 先看清楚：现在接上能得到什么

| | 现在接上 | 等同步写好以后 |
|---|---|---|
| 用自己的网址打开知识星图，加到 iPad 主屏幕 | ✅ | ✅ |
| 断网也能用 | ✅ | ✅ |
| 设备测试（量网速、试离线保存） | ✅ | 会删掉 |
| **iPad 和电脑的数据自动同步** | ❌ | ✅ |
| 家长密码、授权和取消设备 | ❌ | ✅ |
| 服务器每天自动备份 | ❌ | ✅ |

同步那部分**程序还没写**，不是接上服务器就有。现在每台设备各存各的，换设备靠“下载备份”和“从备份恢复”。

所以有两种做法：

- **先接上**：网址先固定下来，在 iPad 上试好离线和速度，同步写好以后更新一次就能用。推荐。
- **等同步写好再接**：现在继续用预览版，什么都不用动。

⚠️ 同步写好之前，这个网址**没有登录**：知道网址的人都能打开应用。不过他只看得到一个空的应用，看不到孩子的数据，因为数据都在你自己的设备上。

## 2. 选一条路

| | A. Cloudflare | B. 自己的服务器 |
|---|---|---|
| 要准备 | Cloudflare 账号、域名 | 一台 Linux 服务器、域名 |
| 费用 | 免费版 | 服务器的钱 |
| 要不要敲命令 | 不用，网页上点 | 要 |
| 更新 | 代码合并后自动更新 | 自己敲 5 行命令 |
| 系统升级、证书、出故障 | Cloudflare 管 | 你自己管 |
| 国内访问 | 一般能用，速度不稳定 | 国内服务器快，但域名**要先备案**；香港和国外的不用备案 |

没有现成服务器就选 A。已经有服务器，或者 A 在家里打开太慢，选 B。以后想换也可以，换的时候用备份搬数据。

两条路都**必须有 https**：没有 https，浏览器不允许离线使用和加到主屏幕后断网打开。下面的步骤都会配好。

应用要占一个完整的（子）域名，比如 `kg.你的域名`，不能放在 `你的域名/kg/` 这样的路径下。

## 3. 路线 A：Cloudflare

照 [CLOUDFLARE.md](CLOUDFLARE.md) 一步步点，约半小时。最要紧的三处：

- 项目名填 `knowledge-graph-develop`
- 构建命令 `npm run build`
- 部署命令 `npx wrangler deploy --env develop --config adapters/cloudflare/wrangler.jsonc`

做完跳到第 5 节。

## 4. 路线 B：自己的服务器

### 4.1 要求

- Linux，64 位（下面按 Ubuntu 22.04 / 24.04 或 Debian 12 写）
- 内存 1 GB 以上（构建时用到约 350 MB），硬盘空出 2 GB
- 能用 `sudo` 的账号
- 服务器防火墙和云厂商的“安全组”里打开 **80 和 443** 端口。**不要打开 8787**
- 域名加一条 A 记录，指向服务器的 IP

域名还没生效就先不要往下做证书那步。用这句查，应该显示你服务器的 IP：

```bash
getent hosts kg.你的域名
```

### 4.2 装 Node 24

```bash
sudo apt-get update && sudo apt-get install -y git curl xz-utils
```

```bash
cd /tmp
curl -fsSLO https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt
FILE=$(grep -o 'node-v24[^ ]*-linux-x64.tar.xz$' SHASUMS256.txt)
curl -fsSLO https://nodejs.org/dist/latest-v24.x/$FILE
grep " $FILE\$" SHASUMS256.txt | sha256sum -c - && sudo tar -xJf $FILE -C /usr/local --strip-components=1
node -v
```

最后一行显示 `v24.` 开头就对了。ARM 服务器把 `linux-x64` 换成 `linux-arm64`。版本不能低于 22.13。

### 4.3 下载程序并构建

```bash
sudo useradd --system --create-home --home-dir /var/lib/knowledge-graph --shell /usr/sbin/nologin kg
sudo chmod 700 /var/lib/knowledge-graph
```

```bash
sudo git clone --branch develop https://github.com/YuY-QK/knowledge_graph.git /opt/knowledge_graph
sudo chown -R $USER /opt/knowledge_graph
cd /opt/knowledge_graph
npm ci
npm run build
```

看到 `built in` 就是构建好了。程序放在 `/opt/knowledge_graph`，数据放在 `/var/lib/knowledge-graph`，两边分开，更新程序不会碰到数据。

### 4.4 写设置

全部设置：

| 名字 | 填什么 | 不填时 |
|---|---|---|
| `DATA_DIR` | 数据放哪 | 程序目录里的 `.data`，不建议 |
| `HOST` | `127.0.0.1`，只让本机的 Caddy 或 Nginx 访问 | `127.0.0.1` |
| `PORT` | 端口 | `8787` |
| `CHECK_CODE` | 设备测试用的测试码，自己想，英文字母和数字至少 12 位 | 测试接口关着 |
| `WEB_DIR` | 网页放在别处时才填 | 程序目录里的 `apps/web/dist` |

```bash
sudo tee /etc/knowledge-graph.env > /dev/null <<'EOF'
DATA_DIR=/var/lib/knowledge-graph
HOST=127.0.0.1
PORT=8787
CHECK_CODE=换成你自己的测试码
EOF
sudo chmod 600 /etc/knowledge-graph.env
```

测试码不要发到对话里，也不要写进仓库。

### 4.5 开机自动运行

```bash
sudo tee /etc/systemd/system/knowledge-graph.service > /dev/null <<'EOF'
[Unit]
Description=Knowledge Graph
After=network.target

[Service]
User=kg
WorkingDirectory=/var/lib/knowledge-graph
EnvironmentFile=/etc/knowledge-graph.env
ExecStart=/usr/local/bin/node --experimental-strip-types --disable-warning=ExperimentalWarning /opt/knowledge_graph/adapters/local/src/main.ts
Restart=always
RestartSec=5
UMask=0077
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/var/lib/knowledge-graph

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now knowledge-graph
```

```bash
curl http://127.0.0.1:8787/api/health
```

显示 `{"ok":true}` 就是跑起来了。不对就看日志：

```bash
sudo journalctl -u knowledge-graph -n 50 --no-pager
```

### 4.6 配 https

**服务器上没有别的网站：用 Caddy**，证书自动申请、自动续期。

```bash
sudo apt-get install -y caddy
```

```bash
sudo tee /etc/caddy/Caddyfile > /dev/null <<'EOF'
kg.你的域名 {
	encode gzip
	reverse_proxy 127.0.0.1:8787
}
EOF
sudo systemctl reload caddy
```

这会**盖掉**原来的 Caddyfile。如果你本来就在用 Caddy，改成把中间这几行加到原文件末尾。

**已经在用 Nginx**：新建 `/etc/nginx/conf.d/knowledge-graph.conf`，不动别的网站。

```nginx
server {
    listen 80;
    server_name kg.你的域名;
    client_max_body_size 20m;
    gzip on;
    gzip_proxied any;
    gzip_types text/css text/javascript application/json image/svg+xml;
    location / {
        proxy_pass http://127.0.0.1:8787;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

再让 certbot 加上证书：

```bash
sudo nginx -t && sudo systemctl reload nginx
```

```bash
sudo apt-get install -y certbot python3-certbot-nginx && sudo certbot --nginx -d kg.你的域名
```

certbot 问要不要把 http 转到 https，选要。

用宝塔这类面板的：新建网站，开反向代理到 `http://127.0.0.1:8787`，再在面板里申请证书，效果一样。面板里如果有“缓存”开关，**关掉**，不然更新后会一直是旧版。

## 5. 接好以后检查

电脑浏览器打开 `https://kg.你的域名`：

1. 看到深蓝色的“知识星图”，地址栏没有“不安全”。
2. 打开 `https://kg.你的域名/api/health`，显示 `{"ok":true}`。
3. 打开过一次以后断开电脑的网，刷新，应用还能打开。

然后在 iPad 上：

1. 用 **Safari** 打开网址 → 分享 → 添加到主屏幕。
2. **从主屏幕图标打开**，以后都从图标进。Safari 里的和图标里的数据不通。
3. 点“设备测试”，照页面从上往下做，结果点“复制结果”发回来。里面没有测试码和网址。

测完把测试接口关上：A 在后台删掉 `CHECK_CODE`；B 删掉设置文件里 `CHECK_CODE` 那行，再执行：

```bash
sudo systemctl restart knowledge-graph
```

## 6. 把原来的数据搬过来

换了网址，对 iPad 来说就是一个新的应用，**原来的记录不会自己过来**：

1. 在**旧的**应用里：家长 → 设置 → 备份 → 下载备份，存到“文件”。
2. 在**新的**应用里（从主屏幕图标打开）：家长 → 设置 → 备份 → 从备份恢复，选刚才的文件。
3. 核对孩子、点亮的星星、错题都在。
4. 确认没问题，用几天以后再删旧的图标。

备份里不含 4 位家长密码，新应用要重新设一个。备份文件里有孩子的昵称和学习记录，没有加密，不要发到群里。

## 7. 以后更新

A：代码合并到 `develop` 后自动更新。

B：

```bash
cd /opt/knowledge_graph
git pull --ff-only
npm ci
npm run build
sudo systemctl restart knowledge-graph
```

两条路都一样：设备下次联网打开时下载新版，应用里会提示更新。

更新后不对劲，先退回上一版：

```bash
cd /opt/knowledge_graph
git log --oneline -5
git checkout <上一版前面那串字符>
npm ci && npm run build && sudo systemctl restart knowledge-graph
```

修好以后执行 `git checkout develop`，再按上面更新。

## 8. 备份服务器上的数据（B）

现在 `/var/lib/knowledge-graph` 里只有设备测试留下的几条，不备份也行。**同步写好以后，全家的记录都在这里，必须备份**，那时每天跑一次：

```bash
sudo systemctl stop knowledge-graph
sudo tar -czf /root/knowledge-graph-$(date +%F).tar.gz -C /var/lib knowledge-graph
sudo systemctl start knowledge-graph
```

打出来的文件要再存一份到别的地方（自己的电脑、网盘），服务器坏了才有用。先停再打包，是为了不拷到写了一半的数据；停的几秒里孩子照样能用。

## 9. 常见问题

| 看到什么 | 多半是 | 怎么办 |
|---|---|---|
| 打不开，一直转 | 80、443 没放行，或域名没指过来 | 查安全组；用 4.1 的命令查域名 |
| 国内服务器打开是备案提示 | 域名没备案 | 先备案，或换香港服务器，或走 A |
| 502 Bad Gateway | 程序没跑起来 | 看 4.5 的日志 |
| 写着“网页还没有构建” | 漏了 `npm run build` | 补上，不用重启 |
| 日志里有 `EADDRINUSE` | 8787 被别的程序占了 | 设置文件里换个 `PORT`，Caddy 或 Nginx 里一起改 |
| 日志里有 `unable to open database file` | 数据目录没权限 | `sudo chown -R kg:kg /var/lib/knowledge-graph` |
| 证书申请失败 | 域名没生效，或 80 端口不通 | 处理好再执行 `sudo systemctl reload caddy` |
| 更新了还是旧的 | 应用在用离线存的旧版 | 联网打开，等提示更新；不行就完全关掉应用再开 |
| `npm ci` 很慢或失败 | 国内连 npm 慢 | 先执行 `npm config set registry https://registry.npmmirror.com`（没试过） |
| 断网打不开 | 不是 https，或没从图标打开过 | 检查地址；联网从图标打开一次，等半分钟 |

## 10. 安全

- 8787 不对外开放，只走 https。
- 服务器用密钥登录，关掉密码登录；系统更新开着。
- Cloudflare 账号开两步验证。
- 域名、IP、测试码、密钥都不写进仓库、不发到对话里。仓库是公开的。

## 11. 同步还差什么

服务器接好后还要写的程序。数据怎么存、两种服务器怎么切换已经写好并测过，下面这些没有：

| 接口 | 做什么 |
|---|---|
| `POST /api/setup` | 第一次用时设家长密码，要输你在服务器上填的安装码 |
| `POST /api/login` | 新设备输家长密码来授权 |
| `POST /api/sync` | 发上去本机的改动，拿回别的设备的改动 |
| `GET /api/devices`、`DELETE /api/devices/:id` | 看有哪些设备，取消授权 |
| `POST /api/erase` | 删除孩子、清空记录，所有设备一起删 |
| `POST /api/export`、`POST /api/restore` | 整份下载、恢复 |

再加上应用里的同步程序和每天自动备份。规则都定好了，在[技术设计](../docs/TECH_DESIGN_v1.0.md)的第 6、7 节。

写好以后你要做的只有：更新一次，在服务器上多填一个安装码，每台设备输一次家长密码。各设备上原来的记录会合到一起，不用重录。

## 12. 哪些没试过

- 试过：下载 Node 官方包、`npm ci`、构建、用 4.5 那条命令在独立的数据目录里启动、Caddy 和 Nginx 转发、https 下断网重新打开、Cloudflare 部署配置的本机检查。
- **没试过**：真的域名和 certbot 申请证书、systemd 开机启动（试的环境里没有 systemd，只查过写法）、国内镜像、ARM 服务器、宝塔、真实的 Cloudflare 账号、真 iPad。
