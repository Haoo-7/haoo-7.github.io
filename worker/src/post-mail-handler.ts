import { PostFeedSchema, type SendMail } from './contracts/post-mail';
import type { PostMailRepository } from './post-mail-repository';
import { hmacSha256 } from './verification';

const SITE = 'https://haoo-7.github.io/';

export class PostMailHandler {
  constructor(
    private readonly repository: PostMailRepository,
    private readonly secret: string,
    private readonly send: SendMail,
  ) {}

  async run(): Promise<void> {
    const response = await fetch(SITE + 'subscription-feed.json', { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('Subscription feed unavailable');
    const feed = PostFeedSchema.parse(await response.json());
    const posts = new Map(feed.posts.map(p => [p.slug, p]));
    await this.repository.enqueue(feed);
    const queue = await this.repository.due([...posts.keys()], Date.now());
    for (const item of queue) {
      const post = posts.get(item.slug);
      if (!post) continue;
      const recipient = await this.repository.claim(item, Date.now());
      if (!recipient) continue;
      const zh = recipient.lang === 'zh';
      const home = SITE + (zh ? 'zh/' : '');
      const title = zh ? post.title : post.titleEn || post.title;
      const summary = zh ? post.description : post.dekEn || post.description;
      const signature = await hmacSha256(this.secret, 'unsubscribe:' + item.id);
      const link = home + 'subscribe/#unsubscribe=' + item.id + '.' + signature;
      try {
        await this.send({
          email: recipient.email,
          key: 'post-' + item.id + '-' + post.slug,
          subject: 'Haoo · ' + title.replace(/[\r\n]+/g, ' '),
          text: [title, summary, home + 'writing/' + item.slug + '/', 'Haoo',
            (zh ? '退订新文章通知' : 'Unsubscribe') + '\n' + link].join('\n\n'),
        });
      } catch {
        console.warn('Post delivery failed', post.slug, item.attempts + 1);
        // Leave the lease in place. Do not burn the whole queue on a provider outage.
        break;
      }
      await this.repository.sent(item, Date.now());
    }
  }
}
