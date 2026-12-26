import manifest from "../../food-assets/manifest.json";

type ManifestEntry = {
  file: string;
  bytes?: number;
  url?: string;
};

const DISH_MANIFEST = manifest as Record<string, ManifestEntry>;

const NORMALIZED_DISH_MAP: Record<string, string> = Object.entries(DISH_MANIFEST).reduce(
  (acc, [name, entry]) => {
    acc[name.trim().toLowerCase()] = `/food-assets/${entry.file}`;
    return acc;
  },
  {} as Record<string, string>,
);

const CUISINE_IMAGE_MAP: Record<string, string> = {
  "north indian": "/food-assets/butter-chicken.jpg",
  "south indian": "/food-assets/masala-dosa.jpg",
  biryani: "/food-assets/hyderabadi-chicken-biryani.jpg",
  chinese: "/food-assets/chilli-paneer.jpg",
  "indo-chinese": "/food-assets/chilli-paneer.jpg",
  street: "/food-assets/pani-puri.jpg",
  "street food": "/food-assets/pav-bhaji.jpg",
  chaat: "/food-assets/bhel-puri.jpg",
  desserts: "/food-assets/gulab-jamun.jpg",
  dessert: "/food-assets/rasmalai.jpg",
  healthy: "/food-assets/quinoa-salad.jpg",
  salads: "/food-assets/paneer-tikka-salad.jpg",
  bowls: "/food-assets/grilled-chicken-bowl.jpg",
  coastal: "/food-assets/prawn-curry.jpg",
  seafood: "/food-assets/fish-fry.jpg",
  mughlai: "/food-assets/rogan-josh.jpg",
  punjabi: "/food-assets/chole-bhature.jpg",
  kashmiri: "/food-assets/rogan-josh.jpg",
  rolls: "/food-assets/chicken-kathi-roll.jpg",
};

export const HERO_DISH_IMAGES = [
  {
    src: "/food-assets/butter-chicken.jpg",
    title: "Butter Chicken",
    subtitle: "Rich & creamy classic",
    eta: "24 min",
    rating: "4.8",
  },
  {
    src: "/food-assets/hyderabadi-chicken-biryani.jpg",
    title: "Hyderabadi Biryani",
    subtitle: "Aromatic dum-cooked",
    eta: "28 min",
    rating: "4.7",
  },
  {
    src: "/food-assets/masala-dosa.jpg",
    title: "Masala Dosa",
    subtitle: "Crisp & golden",
    eta: "18 min",
    rating: "4.6",
  },
  {
    src: "/food-assets/paneer-butter-masala.jpg",
    title: "Paneer Butter Masala",
    subtitle: "Vegetarian favorite",
    eta: "22 min",
    rating: "4.7",
  },
];

export function getDishImage(dishName: string, cuisine?: string): string {
  const key = dishName.trim().toLowerCase();
  if (NORMALIZED_DISH_MAP[key]) {
    return NORMALIZED_DISH_MAP[key];
  }

  for (const [known, path] of Object.entries(NORMALIZED_DISH_MAP)) {
    if (key.includes(known) || known.includes(key)) {
      return path;
    }
  }

  return cuisine ? getCuisineImage(cuisine) : "/food-assets/paneer-butter-masala.jpg";
}

export function getCuisineImage(cuisine: string): string {
  const key = cuisine.trim().toLowerCase();
  if (CUISINE_IMAGE_MAP[key]) {
    return CUISINE_IMAGE_MAP[key];
  }

  for (const [known, path] of Object.entries(CUISINE_IMAGE_MAP)) {
    if (key.includes(known) || known.includes(key)) {
      return path;
    }
  }

  return "/food-assets/dal-makhani.jpg";
}
