import React from 'react';

type OptimizedImageProps = React.ImgHTMLAttributes<HTMLImageElement> & {
  width?: number;
  height?: number;
};

export function OptimizedImage({ width, height, style, ...props }: OptimizedImageProps) {
  return <img loading="lazy" decoding="async" width={width} height={height} style={style} {...props} />;
}
