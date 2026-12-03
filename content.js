/* ===== 網站設定 =====
   作品與得獎名單改由 Google 試算表「畫作上傳」分頁自動帶入，
   平常只要在試算表填資料，不用再改這個檔案。 */
const SITE = {
  deadline: "2027/1/23（六）17:00截止",
  formUrl: "https://docs.google.com/forms/d/e/1FAIpQLScoUBHQNFneUOUD2DYlApitpX0ftXBJ8q8Qdxo1l6DjhjZsvw/viewform?usp=header",
  qrImage: "images/EDM.JPG",

  // ← 貼上 Apps Script 部署後的網頁應用程式網址（結尾是 /exec）
  apiUrl: "https://script.google.com/macros/s/AKfycbxj_paqEu70Rjkcy-VB4E6WxyhQNFYi2Uf_9A851tdy7GMeXqSgY4VnG6OAPmk7ppS_bg/exec",

  // 以下是「備用資料」：apiUrl 留空，或試算表讀取失敗時才會顯示
  works: [
    { image: "images/0011.jpg", title: "嘻嘻", reason: "因為我是我", featured: true },
    { image: "images/0012.jpg", title: "拉芙U", reason: "焦慮到變形但還是很滿足", featured: true },
    { image: "images/0016.jpg", title: "爆", reason: "煩死了", featured: true },
    { image: "images/0017.jpg", title: "無助的紅髮老師", reason: "早上帶小組好吵控制不了", featured: flase },
    { image: "images/0018.jpg", title: "雜毛精靈", reason: "心事很多但很複雜", featured: true },
    { image: "images/0020.jpg", title: "緊張", reason: "要開會", featured: flase },
  ],

  winners: [
    { prize: "情緒共鳴獎", name: "尚未開獎" },
    { prize: "我的百變怪", name: "尚未開獎" },
  ]
};
