import type { NextConfig } from "next";

// 独自ドメイン https://gomieru.jp をルート("/")から配信する構成。
// GitHub Pagesのプロジェクトサイト(https://<user>.github.io/<repo>/)を
// 使っていた際はbasePath/assetPrefixで/gomieruを付与していたが、
// 独自ドメイン移行後は不要になったため削除した。
const nextConfig: NextConfig = {
  trailingSlash: true,
  output: "export",
  // next dev / build の「アップグレード通知」を止め、AGENTS.md への追記を防ぐ。
  // 脆弱性は CI の npm audit で確認する。
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
