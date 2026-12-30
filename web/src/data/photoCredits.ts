import { foodPhotos } from './foodPhotos.ts';
import { cityPhotos } from './cityHighlights.ts';

// Local WebP derivatives of Wikimedia Commons photographs, resized and
// re-encoded. Each retains its source license. Credits appear in card details.
export const photoCredits: Record<string, { author: string; source: string; license: string; licenseUrl: string }> = {
  ...cityPhotos,
  ...foodPhotos,
  "event-alt-antique": {
    "author": "Maarten Heerlien from Voorschoten, The Netherlands",
    "source": "https://commons.wikimedia.org/wiki/File:Flea_market_at_T%C5%8D-ji_temple_grounds,_Kyoto_(6155553021).jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "event-alt-tea-night": {
    "author": "lumoplank",
    "source": "https://commons.wikimedia.org/wiki/File:Kodai-ji,_Kyoto_-_Kodaiji7304.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "event-craft-fair": {
    "author": "Daderot",
    "source": "https://commons.wikimedia.org/wiki/File:Main_hall_-_Hyakumanben_chion-ji_-_Kyoto_-_DSC06541.JPG",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "exp-alt-bamboo": {
    "author": "Lombroso",
    "source": "https://commons.wikimedia.org/wiki/File:Zaru,_made_from_bamboo_(2015-10-08).JPG",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "exp-alt-bookbind": {
    "author": "Hinonbey",
    "source": "https://commons.wikimedia.org/wiki/File:Fukurotoji1.JPG",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "exp-alt-kintsugi": {
    "author": "Haragayato",
    "source": "https://commons.wikimedia.org/wiki/File:Kintugi.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "exp-calligraphy": {
    "author": "Douglas Perkins",
    "source": "https://commons.wikimedia.org/wiki/File:Japanese_calligraphy_in_action_01.jpg",
    "license": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0"
  },
  "exp-incense": {
    "author": "Gryffindor",
    "source": "https://commons.wikimedia.org/wiki/File:%E9%A6%99%E9%81%93_(1).JPG",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "food-alt-bento": {
    "author": "MUSUBI KILN",
    "source": "https://commons.wikimedia.org/wiki/File:Shokado_Bento_by_MUSUBI_KILN_-_51502422524.jpg",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"
  },
  "food-alt-soba": {
    "author": "Evelyn-rose",
    "source": "https://commons.wikimedia.org/wiki/File:Zaru-Soba-1.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "food-morning-deli": {
    "author": "Kykk wiki",
    "source": "https://commons.wikimedia.org/wiki/File:Asagayu_Hyotei.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "idea-exp-cooking": {
    "author": "Maarten Heerlien from Voorschoten, The Netherlands",
    "source": "https://commons.wikimedia.org/wiki/File:Cook_preparing_food_in_a_small_restaurant_in_Kyoto_(48884965623).jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "idea-exp-cycling": {
    "author": "Stephen Kelly from San Francisco, CA, USA",
    "source": "https://commons.wikimedia.org/wiki/File:Bicycle,_Kyoto_(19819122713).jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "idea-exp-kimono": {
    "author": "Greg",
    "source": "https://commons.wikimedia.org/wiki/File:Kimono_lady_at_Gion,_Kyoto.jpg",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"
  },
  "idea-exp-sento": {
    "author": "Thirteen-fri",
    "source": "https://commons.wikimedia.org/wiki/File:Funaoka_Onsen_20180410_01.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-food-gyoza": {
    "author": "Adryan R. Villanueva",
    "source": "https://commons.wikimedia.org/wiki/File:Japanese_pan_fried_gyoza.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-food-nishiki": {
    "author": "David Stanley from Nanaimo, Canada",
    "source": "https://commons.wikimedia.org/wiki/File:Nishiki_Market,_Kyoto%3B_December_2016.jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "idea-food-ochazuke": {
    "author": "Blue Lotus from Kyoto",
    "source": "https://commons.wikimedia.org/wiki/File:Chazuke_in_Kyoto.jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "idea-food-saba-sushi": {
    "author": "MemColorLab",
    "source": "https://commons.wikimedia.org/wiki/File:Mackerel_sushi_(sabazushi).jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-food-shojin": {
    "author": "サフィル",
    "source": "https://commons.wikimedia.org/wiki/File:JapaneseBuddhistCuisineInSpring_ShojinRyouri.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-food-sukiyaki": {
    "author": "Miyuki Meinaka",
    "source": "https://commons.wikimedia.org/wiki/File:Sendai_Beef_for_Sukiyaki.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-food-udon": {
    "author": "Blue Lotus from Tokyo",
    "source": "https://commons.wikimedia.org/wiki/File:Nabeyaki_udon.jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "idea-food-unagi": {
    "author": "valium",
    "source": "https://commons.wikimedia.org/wiki/File:Unaju,_grilled_eel_on_the_rice.jpg",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"
  },
  "idea-shop-furoshiki": {
    "author": "Culture Japon",
    "source": "https://commons.wikimedia.org/wiki/File:Furoshiki,_traditional_japanese_wrapping_technique_with_cloths_(2).jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-shop-kitchenware": {
    "author": "Simon Speed",
    "source": "https://commons.wikimedia.org/wiki/File:Japan_kitchen_utility_or_slicing_Knife.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "idea-shop-nishijin": {
    "author": "lesteph",
    "source": "https://commons.wikimedia.org/wiki/File:Kyoto_Nishijin_Textile_show.jpg",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"
  },
  "idea-shop-pickles": {
    "author": "Gavin Anderson",
    "source": "https://commons.wikimedia.org/wiki/File:Tsukemono_shop_by_Gavin_Anderson_in_Nishiki_Ichiba,_Kyoto.jpg",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"
  },
  "idea-shop-shichimi": {
    "author": "CNEcija12345",
    "source": "https://commons.wikimedia.org/wiki/File:Shichimi_togarashiCNE_01.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-shop-station-gifts": {
    "author": "Dr.yellow",
    "source": "https://commons.wikimedia.org/wiki/File:Kyoto_station_Shinkansen_concourse_souvenir_shop_%22Kyo-no-miyage%22.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-shop-tea": {
    "author": "おいでやす千年の都",
    "source": "https://commons.wikimedia.org/wiki/File:Uji_tea_box_01.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "idea-sight-arashiyama-bamboo": {
    "author": "Mitchwandrew",
    "source": "https://commons.wikimedia.org/wiki/File:Arashiyama_Bamboo_Grove.jpg",
    "license": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0"
  },
  "idea-sight-ginkakuji": {
    "author": "Yamato369",
    "source": "https://commons.wikimedia.org/wiki/File:Ginkakuji_20181015d.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "idea-sight-gyoen": {
    "author": "Domenico Convertini from Zurich, Schweiz",
    "source": "https://commons.wikimedia.org/wiki/File:Kyoto_Gyoen_National_Garden_(48890751547).jpg",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"
  },
  "idea-sight-kinkakuji": {
    "author": "Marco Almbauer",
    "source": "https://commons.wikimedia.org/wiki/File:Kinkaku_in_Kyoto.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "idea-sight-national-museum": {
    "author": "先従隗始",
    "source": "https://commons.wikimedia.org/wiki/File:Kyoto_National_Museum_20200909_02.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "idea-sight-nijo": {
    "author": "Keith Pomakis",
    "source": "https://commons.wikimedia.org/wiki/File:Nijo_Castle.jpg",
    "license": "CC BY-SA 2.5",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.5"
  },
  "idea-sight-railway-museum": {
    "author": "Saigen Jiro",
    "source": "https://commons.wikimedia.org/wiki/File:D51_1_in_Kyoto_Railway_Museum.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "idea-sight-ryoanji": {
    "author": "Bjørn Christian Tørrissen",
    "source": "https://commons.wikimedia.org/wiki/File:Ryoan-ji-Garden-2018.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-sight-sanjusangendo": {
    "author": "Syohei Arai",
    "source": "https://commons.wikimedia.org/wiki/File:Sanjusangendo.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-sight-shimogamo": {
    "author": "ja:User:NEON / User:NEON_ja",
    "source": "https://commons.wikimedia.org/wiki/File:Tadasu_no_mori_200906a.jpg",
    "license": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0"
  },
  "idea-stay-apartment": {
    "author": "Apartman 218",
    "source": "https://commons.wikimedia.org/wiki/File:Apartment_218_kitchen_1.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-stay-arashiyama": {
    "author": "ajari from Japan",
    "source": "https://commons.wikimedia.org/wiki/File:Togetsukyo_01.jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "idea-stay-karasuma": {
    "author": "Raf24~commonswiki",
    "source": "https://commons.wikimedia.org/wiki/File:Karasuma-dori,_Kyoto.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-stay-nishijin": {
    "author": "NevinThompson",
    "source": "https://commons.wikimedia.org/wiki/File:Older_shopfront_in_Nishijin,_Kyoto,_December_2022.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-stay-okazaki": {
    "author": "KimonBerlin",
    "source": "https://commons.wikimedia.org/wiki/File:Okazaki_canal,_with_the_great_Heian_shrine_torii_above_the_cherry_trees_(3476990053).jpg",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"
  },
  "idea-stay-sanjo": {
    "author": "nobu3withfoxy from Iga,Mie, Japan",
    "source": "https://commons.wikimedia.org/wiki/File:%E4%B8%89%E6%9D%A1%E5%A4%A7%E6%A9%8B_Sanjo_Ohashi_(22402221530).jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "idea-stay-station": {
    "author": "MaedaAkihiko",
    "source": "https://commons.wikimedia.org/wiki/File:Kyoto-STA_Central.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "idea-sweets-bakery": {
    "author": "Kcha5933",
    "source": "https://commons.wikimedia.org/wiki/File:Japanese_pastry.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "idea-sweets-fruit-sandwich": {
    "author": "Kykk wiki",
    "source": "https://commons.wikimedia.org/wiki/File:Yaoiso_Fruits_sand.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "idea-sweets-kakigori": {
    "author": "Darkware",
    "source": "https://commons.wikimedia.org/wiki/File:Lemon-kakigori.jpg",
    "license": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0"
  },
  "idea-sweets-kissaten": {
    "author": "電車(新幹線)でゴー！",
    "source": "https://commons.wikimedia.org/wiki/File:Cafe_DEPOT_Coffee_%26_Pudding.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "shop-alt-incense": {
    "author": "Jun OHWADA",
    "source": "https://commons.wikimedia.org/wiki/File:Japanese_Incense.jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "shop-vintage-books": {
    "author": "007 Tanuki",
    "source": "https://commons.wikimedia.org/wiki/File:Used_books_001.jpg",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0"
  },
  "sight-alt-daitokuji": {
    "author": "Blue Lotus",
    "source": "https://commons.wikimedia.org/wiki/File:Daitokuji_garden_217494652_73050b992a_o.jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "sight-alt-fushimi-dawn": {
    "author": "Sizableframe",
    "source": "https://commons.wikimedia.org/wiki/File:Fushimi_Inari_Shrine_August_2019.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "sight-alt-kamo-delta": {
    "author": "Yoshi Canopus",
    "source": "https://commons.wikimedia.org/wiki/File:Stepping_stones_in_Kamo_River,_Kyoto.jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "sight-alt-philosopher": {
    "author": "shankar s.",
    "source": "https://commons.wikimedia.org/wiki/File:The_Philosophers_Walk_is_about_2km_long_and_runs_along_a_canal.jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "sight-alt-shorenin": {
    "author": "Christophe95",
    "source": "https://commons.wikimedia.org/wiki/File:Zen_garden_at_Shoren-in.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "sight-kiyomizu": {
    "author": "Bernard Spragg. NZ from Christchurch, New Zealand",
    "source": "https://commons.wikimedia.org/wiki/File:Kiyomizu-dera_Temple.Kyoto._Japan_(50361443956).jpg",
    "license": "CC0",
    "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
  },
  "sight-nanzen-aqueduct": {
    "author": "Naokijp",
    "source": "https://commons.wikimedia.org/wiki/File:Nanzenji_aqueduct_001.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "sight-shirakawa-walk": {
    "author": "Nullumayulife",
    "source": "https://commons.wikimedia.org/wiki/File:Fake_gaisha_on_Shirakawa_Tatsumi_Bridge_at_Gion_area_in_Kyoto,_Japan%3B_%E5%A4%89%E8%BA%AB%E8%88%9E%E5%A6%93%E3%81%A8%E7%99%BD%E5%B7%9D%E5%B7%BD%E6%A9%8B%E3%80%81%E7%A5%87%E5%9C%92%E3%80%81%E4%BA%AC%E9%83%BD_(4496533708).jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "stay-alt-kamogawa": {
    "author": "NevinThompson",
    "source": "https://commons.wikimedia.org/wiki/File:Kamo_River_sandbank_and_Pontocho_at_dusk,_Kyoto,_December_2022.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  },
  "stay-higashiyama-machiya": {
    "author": "Ari Helminen",
    "source": "https://commons.wikimedia.org/wiki/File:Gion_street_(house).jpg",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0"
  },
  "sweets-alt-parfait": {
    "author": "User: (WT-shared) Shirakawa-yobune at wts wikivoyage",
    "source": "https://commons.wikimedia.org/wiki/File:KyotoTsujiri.jpg",
    "license": "CC BY-SA 1.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/1.0"
  },
  "sweets-roasted-tea-cafe": {
    "author": "Francois Mathieu",
    "source": "https://commons.wikimedia.org/wiki/File:Hojicha.jpg",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"
  }
};
