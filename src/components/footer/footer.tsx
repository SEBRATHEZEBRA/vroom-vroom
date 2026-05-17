import Image from "next/image";

export const Footer = () => {
  return (
    <footer className='flex justify-between flex-row items-center h-14 border-t border-border text-muted-foreground px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full'>
      <Image
        src='/powered-by-strava.png'
        alt='Powered by Strava'
        width={140}
        height={35}
      />
      <p className='text-xs'>&copy; 2025 vroom-vroom</p>
    </footer>
  );
};
