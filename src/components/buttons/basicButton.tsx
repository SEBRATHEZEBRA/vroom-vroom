interface BasicButtonProps {
  text?: string;
  children?: React.ReactNode;
  onClick?: () => void;
}

export const BasicButton = ({children, text, onClick}: BasicButtonProps) => {
  return (
    <button className="px-6 hover:scale-125" onClick={onClick}>{children || text}</button>
  );
};