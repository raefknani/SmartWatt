// Concatène des classes en ignorant les valeurs vides (évite une dépendance « clsx »).
export const cx = (...classes) => classes.filter(Boolean).join(' ')
