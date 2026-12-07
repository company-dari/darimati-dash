/* 배포할 때 자동으로 다시 구워지는 파일 — 손으로 고칠 필요 없습니다.
   (qr/snapshot.py 가 구글시트를 읽어서 여기에 덮어씁니다)

   왜 있냐면: 구글이 잠깐 느리거나 죽어도 인쇄된 QR이 살아 있어야 하기 때문입니다.
   평소에는 안 쓰이고, 실시간 조회가 실패한 순간에만 이 값이 손님을 구합니다. */
window.QR = {
  api: "https://script.google.com/macros/s/AKfycbx4EqPZxQlkC6u9EDUq9ttWf5cuoRnvaurxuEBnd0MZWOq6w1q_Vjjdax5vPeob_kLinQ/exec",
  map: {
    "join": "https://www.darimati.us/pages/join",
    "coach": "https://www.darimati.us/pages/coach",
    "f45-yeonsinnae": "https://www.darimati.us/pages/br001-f45-yeonsinnae",
    "f45-boramae": "https://www.darimati.us/pages/br001-f45-boramae",
    "f45-sinyongsan": "https://www.darimati.us/pages/br001-f45-sinyongsan",
    "anytime": "https://www.darimati.us/pages/br001-anytime",
    "f45-hapjeong": "https://www.darimati.us/pages/br001-f45-hapjeong-20?utm_source=f45&utm_medium=partner&utm_campaign=hapjeong20&utm_content=qr",
    "f45-dangsan": "https://www.darimati.us/pages/br001-f45-dangsan",
    "f45-songdo": "https://www.darimati.us/pages/br001-f45-songdo",
    "f45-suyu": "https://www.darimati.us/pages/br001-f45-suyu",
    "f45-beomgye": "https://www.darimati.us/pages/br001-f45-beomgye",
    "f45-yeouido": "https://www.darimati.us/pages/br001-f45-yeouido",
    "f45-bupyeong": "https://www.darimati.us/pages/br001-f45-bupyeong",
    "f45-cheongna": "https://www.darimati.us/pages/br001-f45-cheongna",
    "f45-hwajeong": "https://www.darimati.us/pages/br001-f45-hwajeong",
    "mangrove": "https://darimati.github.io/inventory-dashboard/qr-mangrove.html",
    "hyundai-popup": "https://store.kakao.com/darimati/products/724477023",
    "rungongdeok": "https://www.darimati.us/pages/br001-rungongdeok",
    "crossfit-jungsim": "https://www.darimati.us/pages/br001-crossfit-jungsim",
    "f45-yeoksam": "https://www.darimati.us/pages/br001-f45-yeoksam",
    "f45-gangnam": "https://www.darimati.us/pages/br001-f45-gangnam",
    "f45-gongdeok": "https://www.darimati.us/pages/br001-f45-gongdeok",
    "f45-gyodae": "https://www.darimati.us/pages/br001-f45-gyodae",
    "f45-hannam": "https://www.darimati.us/pages/br001-f45-hannam",
    "hyundai-popup-survey": "https://company-dari.github.io/darimati-dash/popup-survey/",
    "br001-preorder": "https://www.darimati.us/pages/br001-preorder?utm_source=qr&utm_medium=offline&utm_campaign=qr-br001-preorder",
    "ispo-booth": "https://www.darimati.us/en/pages/ispo?utm_source=ispo2026&utm_medium=qr&utm_campaign=ispo2026&utm_content=booth",
    "seongsu-popup": "https://www.darimati.us/products/br-001-core-black-gb?utm_source=seongsu-popup&utm_medium=qr&utm_campaign=br001-black",
    "f45-sinsa": "https://www.darimati.us/pages/br001-f45-sinsa-15?utm_source=f45&utm_medium=partner&utm_campaign=sinsa15&utm_content=qr",
    "f45-yeongtong": "https://www.darimati.us/pages/br001-f45-yeongtong",
    "f45-seongsu": "https://www.darimati.us/pages/br001-f45-seongsu",
    "f45-sinjungdong": "https://www.darimati.us/pages/br001-f45-sinjungdong",
    "f45-ilsan": "https://www.darimati.us/pages/br001-f45-ilsan",
    "box-coupon": "https://www.darimati.us/collections/all?utm_source=box_insert&utm_medium=qr&utm_campaign=box10_coupon&utm_content=parcel",
    "f45-gwanghwamun-20": "https://www.darimati.us/pages/br001-f45-gwanghwamun-20?utm_source=f45&utm_medium=partner&utm_campaign=gwanghwamun20&utm_content=qr",
    "f45-guro-20": "https://www.darimati.us/pages/br001-f45-guro-20?utm_source=f45&utm_medium=partner&utm_campaign=guro20&utm_content=qr",
    "crossfit-hannam": "https://www.darimati.us/products/br-001-core-black-crossfit-hannam?utm_source=crossfit-hannam&utm_medium=partner&utm_campaign=crossfit-hannam&utm_content=qr",
    "f45-beomgye-hybrid": "https://www.darimati.us/products/br-001-core-black-f45-beomgye-hybrid?utm_source=f45-beomgye&utm_medium=partner&utm_campaign=f45-beomgye-hybrid&utm_content=qr",
    "bigbro-sangdo": "https://www.darimati.us/products/br-001-core-black-bigbro-sangdo?utm_source=bigbro-sangdo&utm_medium=partner&utm_campaign=bigbro-sangdo&utm_content=qr",
    "f45-godeok-hybrid": "https://www.darimati.us/products/br-001-core-black-f45-godeok-hybrid?utm_source=f45-godeok&utm_medium=partner&utm_campaign=f45-godeok-hybrid&utm_content=qr",
    "gym-congo-hybrid": "https://www.darimati.us/products/br-001-core-black-gym-congo?utm_source=gym-congo&utm_medium=partner&utm_campaign=gym-congo-hybrid&utm_content=qr",
    "revl-gangnam-hybrid": "https://www.darimati.us/products/br-001-core-black-revl-gangnam?utm_source=revl-gangnam&utm_medium=partner&utm_campaign=revl-gangnam-hybrid&utm_content=qr",
    "revl-gangnam-insta": "https://www.darimati.us/pages/trial-follow?utm_source=revl-gangnam&utm_medium=partner&utm_campaign=revl-gangnam-trial&utm_content=qr"
  }
};
