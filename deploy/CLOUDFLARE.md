# Cloudflare 开通步骤（测试环境）

> 接服务器的总说明（选哪条路、接上有什么、怎么搬数据）见 [SERVER.md](SERVER.md)，这里只讲 Cloudflare 怎么点。

这份步骤只开通**测试环境**：发布 `develop` 分支，名字叫 `knowledge-graph-develop`。目的是在你家 iPad 上验证离线、朗读和速度。正式环境以后再开。

Cloudflare 的页面经常改版，下面写的按钮和菜单**名称可能略有不同**。找不到时不要乱点，把你看到的选项告诉我们（截图前先遮掉邮箱、网址和域名）。

## 先记住四件事

1. **测试码、密钥、网址、域名都不要发到对话里，也不要写进仓库。** 仓库是公开的。
2. 域名上如果已经有别的网站或邮箱，**先停下来问**，不要改域名的任何设置。
3. 不用开 Zero Trust，也不要给这个网址加 Access 登录：它的登录会过期，可能影响 iPad 更新和同步。
4. 全程用免费版。如果哪一步要求绑银行卡或付款，先停下来问。

开始前请确认：要测试的代码已经合并到 `develop` 分支（问一下帮你写程序的人）。

## 一、注册账号（电脑上做）

1. 打开 <https://dash.cloudflare.com/sign-up>。
2. 填邮箱和一个没在别处用过的密码，点注册。
3. 打开邮箱，点验证邮件里的链接。

## 二、打开两步验证

1. 在 Cloudflare 页面右上角点头像，进“My Profile（个人资料）”。
2. 点“Authentication（身份验证）”。
3. 找到“Two-Factor Authentication（两步验证）”，点开启。
4. 按提示用手机上的验证器应用扫二维码，输入它显示的数字。
5. 页面给出的**恢复码**抄下来或打印出来，收好。手机丢了要靠它。

## 三、连接 GitHub 仓库

1. 左边菜单找到“Workers & Pages”（可能在“Compute”下面）。
2. 点“Create（创建）”。
3. 选“Import a repository（导入仓库）”或“Connect to Git”，选 GitHub。
4. 弹出 GitHub 授权页面时，选 **“Only select repositories”**。
5. 在下拉框里**只勾这一个仓库** `knowledge_graph`，然后确认安装。
6. 回到 Cloudflare，选中这个仓库。
7. 项目名称（Project name / Worker name）填：`knowledge-graph-develop`。要一字不差。
8. “Build command（构建命令）”填：

   ```
   npm run build
   ```

9. “Deploy command（部署命令）”填：

   ```
   npx wrangler deploy --env develop --config adapters/cloudflare/wrangler.jsonc
   ```

10. “Root directory（根目录）”保持默认，不用填。
11. 如果这一页能选分支，选 `develop`。如果有“非生产分支也构建”之类的勾选框，取消勾选。
12. 点“Create / Deploy（创建并部署）”。

## 四、确认发布的是 develop 分支

1. 进入刚建好的 `knowledge-graph-develop`。
2. 点“Settings（设置）”，找到“Build（构建）”部分。
3. 找到“Branch control（分支控制）”，把生产分支改成 `develop`，保存。
4. 同一处如果有“非生产分支构建”的开关，关掉。
5. 点“Deployments（部署）”看最近一次构建。显示成功就继续。
6. 如果第一次构建失败，或者它用的是别的分支：改好分支后，请帮你写程序的人往 `develop` 推送一次，会自动重新构建。还是失败，就把构建日志里红色的那几行发回来（先看一眼，里面不要带邮箱和网址）。

## 五、加测试码

测试码是你自己想的一串字符，用来防止别人调用测试接口。要求：只用英文字母和数字，至少 12 位。记在只有你能看到的地方。

1. 在 `knowledge-graph-develop` 的“Settings（设置）”里找到“Variables and Secrets（变量和密钥）”。
2. 点“Add（添加）”。
3. 类型选 **“Secret（密钥）”**。不要选普通变量（Text / Plaintext）：普通变量能被看到，下次发布还可能被清掉。
4. 名称填：`CHECK_CODE`
5. 值填你的测试码。
6. 点“Deploy / Save（保存并部署）”。

## 五之二、加同步码（多设备同步）

同步码让你的几台设备互通数据。没设它，同步就不开。要求：只用英文字母和数字，至少 12 位，**最好让密码管理器随机生成一串 20 位的**，不要用生日、名字，也不要和别的密码一样。拿到它的人能看到、能改全部记录。

1. 和上一节一样，在“Variables and Secrets（变量和密钥）”里点“Add（添加）”。
2. 类型选 **“Secret（密钥）”**，名称填 `SYNC_CODE`，值填你的同步码，保存并部署。
3. 先在**已经有记录的那台设备**上：家长 → 设置 → 备份，下载一份备份；再点“多设备同步”下面的“连上同步”，填同步码。
4. 看到“都传好了”，再到别的设备上打开同一个网址，在欢迎页点“别的设备上已经有了，连上同步”。**不要先加孩子**，不然会变成两个。

设备丢了：在后台把 `SYNC_CODE` 换成新的，再给剩下的每台设备重填一次。

## 六、绑定自己的域名

系统自带的网址是 `workers.dev` 结尾的，**在中国大陆可能打不开**，所以要绑一个自己域名的子域名（比如在你的域名前面加 `test.`）。

先看你的域名是不是已经在 Cloudflare 里（左边菜单的域名列表里能看到它）。

- **已经在**：直接做下面第 1 步。
- **还不在**：需要先把域名交给 Cloudflare 解析（添加域名，选免费版，然后到买域名的网站修改“域名服务器”）。**如果这个域名上有别的网站或邮箱，先停下来问。** 不确定有没有，也先问。

1. 进 `knowledge-graph-develop` 的“Settings（设置）”。
2. 找到“Domains & Routes（域名和路由）”。
3. 点“Add（添加）”，选“Custom domain（自定义域名）”。
4. 填子域名，确认。
5. 等几分钟，在电脑浏览器里打开这个网址。能看到深蓝色的“知识星图”就成了。

6. 关掉访问统计：左边菜单找到“Web Analytics（网站分析）”，找到你的域名，点“Manage site（管理）”，选“Disable（停用）”。绑定域名后它可能自动打开，往网页里加一段 Cloudflare 的统计脚本。我们用不到，孩子用的网页里也不该有。

## 七、在 iPad 上测试

1. 在 iPad 上用 **Safari** 打开你的网址。
2. 点“分享”按钮（方框加向上的箭头）。
3. 选“添加到主屏幕”，点“添加”。
4. 回到主屏幕，**从“知识星图”图标打开**（以后都从图标打开）。
5. 点“设备测试”。
6. 照页面从上往下做。第 2 步输入第五节设的测试码。
7. 第 3 步最后要在电脑上打开同一个网址，点“设备测试”，输入同一个测试码。
8. 做完点最下面的“复制结果”，把复制出来的文字发回来。结果里没有测试码和网址。

过 8 天以上再从图标打开一次，看看记录还在不在、“已经过了几天”对不对，再复制一次结果发回来。这 8 天里不要打开它。

全部测完后，可以回到第五节的页面删掉 `CHECK_CODE`，测试接口就关上了。

## 附：本机怎么验证部署配置（给写程序的人）

在仓库根目录运行，不需要登录 Cloudflare：

```sh
npm run build
npx wrangler deploy --dry-run --env develop --config adapters/cloudflare/wrangler.jsonc
```

输出里应该有 `RECORDS`、`BACKUPS`、`ASSETS` 三个绑定。要在本机模拟运行并试测试接口：

```sh
npx wrangler dev --env develop --config adapters/cloudflare/wrangler.jsonc --var CHECK_CODE:随便一个本机用的值
```

本机模拟测不出线上的计算时间和次数限制（比如 PBKDF2 单次 100000 轮的上限，本机不会拦）。
