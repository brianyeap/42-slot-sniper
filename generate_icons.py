#!/usr/bin/env python3
"""
Simple icon generator for 42 Slot Sniper
Creates 16x16, 48x48, and 128x128 PNG icons with a gradient background and target design
"""

try:
    from PIL import Image, ImageDraw
except ImportError:
    print("Error: Pillow is not installed.")
    print("Install it with: pip3 install Pillow")
    exit(1)

def create_icon(size, filename):
    """Create a gradient icon with target design"""
    # Create base image
    img = Image.new('RGB', (size, size))
    draw = ImageDraw.Draw(img)
    
    # Draw gradient background (purple gradient)
    for y in range(size):
        ratio = y / size
        r = int(102 + (118 - 102) * ratio)  # 102 -> 118
        g = int(126 + (75 - 126) * ratio)   # 126 -> 75
        b = int(234 + (162 - 234) * ratio)  # 234 -> 162
        draw.rectangle([(0, y), (size, y+1)], fill=(r, g, b))
    
    # Draw target circles (white)
    center = size // 2
    
    # Outer circle
    outer_radius = int(size * 0.35)
    line_width = max(2, size // 16)
    draw.ellipse(
        [(center - outer_radius, center - outer_radius),
         (center + outer_radius, center + outer_radius)],
        outline='white',
        width=line_width
    )
    
    # Inner dot
    inner_radius = int(size * 0.15)
    draw.ellipse(
        [(center - inner_radius, center - inner_radius),
         (center + inner_radius, center + inner_radius)],
        fill='white'
    )
    
    # Save
    img.save(filename)
    print(f"✓ Created {filename}")

if __name__ == '__main__':
    print("Generating icons for 42 Slot Sniper...")
    create_icon(128, 'icon128.png')
    create_icon(48, 'icon48.png')
    create_icon(16, 'icon16.png')
    print("\n✅ All icons created successfully!")
    print("\nTo use them, uncomment the icon paths in manifest.json")
