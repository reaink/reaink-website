import music from '@/assets/edition-music.webp';
import poem from '@/assets/edition-poem.webp';
import type from '@/assets/edition-type.webp';

interface Artwork {
  src: string;
  thumb: string;
  alt: string;
}

function cover(name: string, alt: string, src = `/artwork/${name}.webp`): Artwork {
  return { src, alt, thumb: `/artwork/${name}-sm.webp` };
}

const projects: Record<string, Artwork | undefined> = {
  'xkinput/keytao': cover('keytao', '成排的金属汉字活字与一枚朱红键帽'),
  'xkinput/keytao-app': cover('keytao-app', '琥珀色键帽下逐层展开的轴芯与弹簧'),
  'reaink/script2video': cover('script2video', '电影胶片从金属片盘中展开，映出一格风景'),
  'xkinput/keytao-next': cover('keytao-next', '从木制索引抽屉里抽出的一张词条卡'),
  'xkinput/keytao-bot': cover('keytao-bot', '电话交换台上连接不同端口的跳线'),
};

const articles: Record<string, Artwork | undefined> = {
  'frontend/uniapp-typescript-completion': cover('type', '红线穿过活字排成的路径迷宫', type.src),
  'frontend/uni-app-graphql': cover('graphql', '蓝色玻璃杆与珠子连成的分支结构'),
  'backend/acme-use-help': cover('acme', '黄铜锁、封蜡和折起的证书'),
  'backend/coupon-accumulation-minus-settlement': cover('coupon', '橙色票券沿齿孔撕成不同长度，旁边放着计数筹码'),
  'media/another-qingming': cover('music', '唱针落在深蓝色黑胶唱片上', music.src),
  'other/hackintosh-install-help': cover('hackintosh', '主板上分开的处理器、插座和铜制散热片'),
  'other/git-clear-big-file': cover('git-history', '剪接台上剪开的磁带和收紧的卷轴'),
  'other/vscode-open-electron-app-error': cover('black-window', '暗房里被一束光照亮边缘的两张底片'),
  'linux/rdesktop-app-share': cover('rdesktop', '两面信号镜之间反射的光束'),
  'poem/2019-10-01': cover('october', '十月傍晚，街市摊棚与雨后的石板路'),
  'backend/service-depoly-nginx-subdomain-conversion': cover('nginx', '黄色道岔分向几条不同的轨道'),
  'frontend/chrome-download-file-name': cover('downloads', '文件夹旁的压字标签机正吐出标签带'),
  'frontend/smart-js': cover('smart-js', '一枚黄色拼块正对着木制拼图中的空位'),
  'poem/luoyuesuishanyin': cover('poem', '木刻群山之间将隐的圆月', poem.src),
  'other/hello-world': cover('hello-world', '白色小纸船在深蓝水面上留下细细的航迹'),
};

export const projectArtwork = (repository: string) => projects[repository.toLowerCase()];
export const articleArtwork = (id: string) => articles[id];
