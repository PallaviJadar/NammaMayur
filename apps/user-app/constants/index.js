export * from './theme';

export const FOOD_CATEGORIES = [
  { id: '1', name: 'Biryani', emoji: '🍛', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=200' },
  { id: '2', name: 'North Indian', emoji: '🍜', image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=200' },
  { id: '3', name: 'South Indian', emoji: '🥘', image: 'https://images.unsplash.com/photo-1630383249896-424e482df921?w=200' },
  { id: '4', name: 'Breakfast', emoji: '🥞', image: 'https://images.unsplash.com/photo-1528207776546-365bb710ee93?w=200' },
  { id: '5', name: 'Chinese', emoji: '🍜', image: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?w=200' },
  { id: '6', name: 'Starters', emoji: '🥗', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=200' },
  { id: '7', name: 'Pizza', emoji: '🍕', image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=200' },
  { id: '8', name: 'Desserts', emoji: '🍰', image: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=200' },
  { id: '9', name: 'Beverages', emoji: '🧃', image: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?w=200' },
  { id: '10', name: 'Fast Food', emoji: '🍔', image: 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=200' },
  { id: '11', name: 'All', emoji: '🍽️', image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=200' },
];

export const CLASSIFIED_CATEGORIES = [
  { id: 'c1', name: 'Grocery', icon: '🛒', color: '#4CAF50' },
  { id: 'c2', name: 'Hotels', icon: '🏨', color: '#2196F3' },
  { id: 'c3', name: 'Milk', icon: '🥛', color: '#03A9F4' },
  { id: 'c4', name: 'Vegetables', icon: '🥦', color: '#8BC34A' },
  { id: 'c5', name: 'Education', icon: '📚', color: '#9C27B0' },
  { id: 'c6', name: 'Auto', icon: '🚗', color: '#FF5722' },
  { id: 'c7', name: 'Car Rent', icon: '🚙', color: '#795548' },
  { id: 'c8', name: 'Electrician', icon: '⚡', color: '#FFC107' },
  { id: 'c9', name: 'Plumber', icon: '🔧', color: '#607D8B' },
  { id: 'c10', name: 'Carpenter', icon: '🪚', color: '#8D6E63' },
  { id: 'c11', name: 'Mechanic', icon: '🔩', color: '#546E7A' },
  { id: 'c12', name: 'AC Repair', icon: '❄️', color: '#0097A7' },
  { id: 'c13', name: 'Hospital', icon: '🏥', color: '#F44336' },
  { id: 'c14', name: 'Medicals', icon: '💊', color: '#E91E63' },
  { id: 'c15', name: 'Bakery', icon: '🥐', color: '#FF9800' },
  { id: 'c16', name: 'Furniture', icon: '🪑', color: '#6D4C41' },
  { id: 'c17', name: 'Rent & Lease', icon: '🏠', color: '#3F51B5' },
  { id: 'c18', name: 'Jobs', icon: '💼', color: '#009688' },
  { id: 'c19', name: 'Buy/Sell', icon: '🏷️', color: '#FF6B35' },
  { id: 'c20', name: 'Contractors', icon: '👷', color: '#FF8F00' },
  { id: 'c21', name: 'Agents', icon: '🤝', color: '#1976D2' },
  { id: 'c22', name: 'Labs', icon: '🔬', color: '#7B1FA2' },
  { id: 'c23', name: 'Water Purifier', icon: '💧', color: '#0288D1' },
  { id: 'c24', name: 'Online Centers', icon: '💻', color: '#00796B' },
  { id: 'c25', name: 'Sweets', icon: '🍬', color: '#C62828' },
];


export const BANNER_IMAGES = [
  {
    id: 'b1',
    image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80',
    title: 'Fresh & Delicious',
    subtitle: 'Order now and get 20% off',
    gradient: ['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)'],
  },
  {
    id: 'b2',
    image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=800&q=80',
    title: 'Pizza Night',
    subtitle: 'Free delivery on orders above ₹300',
    gradient: ['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)'],
  },
  {
    id: 'b3',
    image: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80',
    title: 'Biryani Special',
    subtitle: 'Authentic flavors at your door',
    gradient: ['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)'],
  },
];

export const ORDER_STATUSES = {
  PLACED: 'placed',
  CONFIRMED: 'confirmed',
  PREPARING: 'preparing',
  PICKED_UP: 'picked_up',
  ON_THE_WAY: 'on_the_way',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

export const PAYMENT_METHODS = [
  { id: 'manual_upi', name: 'Manual UPI Payment', icon: '📱' },
  { id: 'cod', name: 'Cash on Delivery', icon: '💵' },
];

