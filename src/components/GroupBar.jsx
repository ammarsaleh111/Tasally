import React from 'react';

const GroupBar = ({ group, isAnimating = false }) => {
  const colorConfig = {
    yellow: 'bg-[hsl(var(--connections-yellow))] text-[hsl(var(--connections-text-light))]',
    green: 'bg-[hsl(var(--connections-green))] text-[hsl(var(--connections-text-light))]',
    blue: 'bg-[hsl(var(--connections-blue))] text-[hsl(var(--connections-text-light))]',
    purple: 'bg-[hsl(var(--connections-purple))] text-[hsl(var(--connections-text-dark))]'
  };

  const color = group.color || ['yellow', 'green', 'blue', 'purple'][group.difficulty - 1];
  const category = group.category || group.theme || "Group";

  return (
    <div 
      className={`
        w-full rounded-lg p-4 mb-2
        ${colorConfig[color] ?? "bg-card text-foreground"}
        ${isAnimating ? 'animate-fade-in-up' : ''}
        transition-all duration-300
      `}
    >
      <div className="text-center">
        <h3 className="font-bold text-lg mb-1 uppercase tracking-wide">
          {category}
        </h3>
        <p className="text-sm font-medium">
          {group.words.join(', ')}
        </p>
      </div>
    </div>
  );
};

export default GroupBar;
