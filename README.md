This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## 開発環境と作業手順

- Node.js は `.nvmrc` の 26 系を使います(`package.json` の `engines` は 24 以上 27 未満)。npm は Node.js に付属する版を使います。
- 作業の前: `git status` で未commitの変更がないことを確かめ、`git pull --ff-only` で更新します。`node -v` と `npm -v` も確認します。
- `package.json` か `package-lock.json` が変わったら `npm ci` を実行します。
- 確認: `npx tsc --noEmit`、`npm run lint`、`npm run build`、`npm test` の順に実行します。
- 作業の後: 差分を確認して commit し、作業中のブランチへ push します。`main` への push は本番公開になります。
- `npm run dev` は起動時に `AGENTS.md` を書き換えることがあります。意図しない差分は commit しないでください。
- Node.js を使えない環境では、文章と資料の編集・確認までにし、ビルドやテストは使える環境か CI で確認します。

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
