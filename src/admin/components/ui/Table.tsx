// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React from 'react';

interface TableProps {
  children: React.ReactNode;
  className?: string;
}

export const Table: React.FC<TableProps> = ({ children, className = '' }) => {
  return (
    <div className="overflow-x-auto">
      <table className={`min-w-full divide-y divide-slate-200 ${className}`}>{children}</table>
    </div>
  );
};

export const TableHeader: React.FC<TableProps> = ({ children }) => {
  return <thead className="bg-slate-50">{children}</thead>;
};

export const TableBody: React.FC<TableProps> = ({ children }) => {
  return <tbody className="bg-white divide-y divide-slate-100">{children}</tbody>;
};

export const TableRow: React.FC<TableProps & { onClick?: () => void }> = ({
  children,
  onClick,
  className = '',
}) => {
  return (
    <tr
      className={`${onClick ? 'cursor-pointer hover:bg-slate-50' : ''} ${className}`}
      onClick={onClick}
    >
      {children}
    </tr>
  );
};

export const TableHead: React.FC<TableProps> = ({ children, className = '' }) => {
  return (
    <th
      className={`px-5 py-2.5 text-left text-xs font-medium text-slate-500 ${className}`}
    >
      {children}
    </th>
  );
};

export const TableCell: React.FC<TableProps> = ({ children, className = '' }) => {
  return <td className={`px-5 py-3 whitespace-nowrap text-sm text-slate-900 ${className}`}>{children}</td>;
};
